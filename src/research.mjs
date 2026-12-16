import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./env.mjs";
import { llm } from "./runware.mjs";
import { search, run } from "./glasser.mjs";

const OUT = join(ROOT, "cache", "runs");
mkdirSync(OUT, { recursive: true });
const save = (name, data) => writeFileSync(join(OUT, `${Date.now()}_${name}.json`), JSON.stringify(data, null, 2));

async function glasserRun(name, args) {
  try {
    const r = await run(args);
    save(name, r);
    return r.status === "COMPLETED" ? r : null;
  } catch (e) {
    console.error(`[glasser] ${name} failed: ${e.message}`);
    return null;
  }
}

export async function research(description, log = console.log) {
  log("Reading the product…");
  const plan = await llm(
    `You are a go-to-market strategist. Product description:\n"""${description}"""\n\n` +
      `Propose exactly 3 distinct ideal customer profiles (ICPs) for this product. For each, give search inputs we will use to verify it with live data.\n` +
      `Return ONLY JSON:\n{"product":{"name":"","summary":"one sentence"},"marketQuestion":"one question about who buys products like this and why",` +
      `"icps":[{"title":"short ICP name","personTitles":["2-3 exact job titles"],"redditQuery":"3-6 words a member of this ICP would type when complaining about the problem"}]}`,
    { json: true },
  );
  log(`Product: ${plan.product.name}. Checking ${plan.icps.length} customer types with live Glasser data…`);

  const { task_id } = await search({
    query: "people search and reddit discussions for ideal customer research",
    limit: 1,
    use_case: `CutTo: find and verify ideal customer profiles for ${plan.product.name}`,
  });

  const exaP = glasserRun("exa_answer", {
    provider: "exa",
    endpoint: "/answer",
    task_id,
    input: { query: plan.marketQuestion },
  });

  const perIcp = await Promise.all(
    plan.icps.map(async (icp, i) => {
      const [people, reddit] = await Promise.all([
        glasserRun(`apollo_icp${i + 1}`, {
          provider: "apollo",
          endpoint: "/api/v1/mixed_people/api_search",
          task_id,
          input: { "person_titles[]": icp.personTitles.slice(0, 3), per_page: 5 },
        }),
        glasserRun(`reddit_icp${i + 1}`, {
          provider: "anyapi",
          endpoint: "/reddit.search",
          task_id,
          input: { query: icp.redditQuery, sort: "relevance", fields: "title,subreddit,score,numComments,permalink,selftext" },
        }),
      ]);
      const ppl = people?.output ?? {};
      const posts = (reddit?.output?.data?.posts ?? reddit?.output?.output?.data?.posts ?? []).slice(0, 5).map((p) => ({
        title: p.title,
        subreddit: p.subreddit,
        score: p.score,
        comments: p.numComments,
        url: p.permalink ? `https://www.reddit.com${p.permalink}` : undefined,
        excerpt: (p.selftext ?? "").slice(0, 300),
      }));
      log(`  ${icp.title}: ${ppl.total_entries ?? "?"} matching people on Apollo, ${posts.length} Reddit threads`);
      return {
        icp,
        apollo: {
          totalPeople: ppl.total_entries ?? null,
          sampleCompanies: (ppl.people ?? []).map((p) => p.organization?.name).filter(Boolean),
          taskUrl: people?.task_url,
        },
        reddit: { posts, taskUrl: reddit?.task_url },
      };
    }),
  );
  const exa = await exaP;
  const market = exa?.output?.answer ?? exa?.output?.output?.answer ?? (exa ? JSON.stringify(exa.output).slice(0, 1500) : null);
  const marketCitations = (exa?.output?.citations ?? []).slice(0, 3).map((c) => c.url);

  log("Writing up the customer types from the evidence…");
  const final = await llm(
    `Product: ${JSON.stringify(plan.product)}\n\nLive research (Glasser: Apollo people search, Reddit search, Exa web answer):\n` +
      JSON.stringify({ market, marketCitations, perIcp }, null, 1).slice(0, 14000) +
      `\n\nKeep the 3 ICPs in the same order and with exactly the same titles as in perIcp. For each, write the pain (one sentence, grounded in the Reddit threads), a hook (a punchy 6-10 word opening line for a short video ad aimed at them), ` +
      `and 2-3 evidence items. Each evidence claim must come from the data above, with source being a URL or "Apollo: N people titled X".\n` +
      `Return ONLY JSON: {"icps":[{"title":"","pain":"","hook":"","evidence":[{"claim":"","source":""}]}]}`,
    { json: true },
  );

  const norm = (s) => String(s ?? "").toLowerCase().trim();
  const result = {
    product: plan.product,
    market: market ? { summary: market, citations: marketCitations } : null,
    icps: final.icps.map((x, i) => {
      const data = perIcp.find((p) => norm(p.icp.title) === norm(x.title)) ?? perIcp[i];
      return {
        id: `icp-${i + 1}`,
        ...x,
        people: data?.apollo,
        redditThreads: data?.reddit.posts.slice(0, 3),
      };
    }),
    glasserTaskUrl: perIcp[0]?.apollo.taskUrl ?? perIcp[0]?.reddit.taskUrl ?? null,
  };
  save("research_result", result);
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const desc = process.argv.slice(2).join(" ");
  console.log(JSON.stringify(await research(desc), null, 2));
}
