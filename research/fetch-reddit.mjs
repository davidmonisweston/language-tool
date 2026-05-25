import { execSync } from 'child_process';
import { writeFileSync } from 'fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function fetchJSON(url) {
  try {
    const result = execSync(`curl -s --max-time 10 -A "${UA}" "${url}"`, { encoding: 'utf8', maxBuffer: 10*1024*1024 });
    return JSON.parse(result);
  } catch { return null; }
}

const QUERIES = [
  'after duolingo', 'finished duolingo', 'speaking practice',
  'pronunciation', 'word order', 'inburgering', 'what next',
  'I understand but', 'writing correction', 'freeze speaking',
];

const posts = new Map();
console.log('=== Searching r/learndutch ===\n');

for (const q of QUERIES) {
  const url = `https://www.reddit.com/r/learndutch/search.json?q=${encodeURIComponent(q)}&sort=top&t=all&limit=8&restrict_sr=1`;
  const data = fetchJSON(url);
  if (!data?.data?.children) { console.log(`  [skip] "${q}"`); continue; }
  const found = data.data.children.filter(p => p.data.score > 5);
  console.log(`  "${q}" -> ${found.length} posts`);
  for (const p of found) if (!posts.has(p.data.permalink)) posts.set(p.data.permalink, p.data);
  execSync('ping -n 2 127.0.0.1 > /dev/null 2>&1 || sleep 1');
}

const topData = fetchJSON('https://www.reddit.com/r/learndutch/top.json?t=all&limit=20');
if (topData?.data?.children) {
  for (const p of topData.data.children) if (!posts.has(p.data.permalink)) posts.set(p.data.permalink, p.data);
  console.log(`  top-all-time -> ${topData.data.children.length} posts`);
}

console.log(`\nTotal unique posts: ${posts.size}`);
const sorted = [...posts.values()].sort((a,b) => b.num_comments - a.num_comments);

const evidence = [];
console.log('\n=== Fetching comments from top threads ===\n');

for (const post of sorted.slice(0, 20)) {
  const thread = fetchJSON(`https://www.reddit.com${post.permalink}.json?sort=top&limit=15`);
  if (!Array.isArray(thread) || thread.length < 2) { console.log(`  [skip] ${post.title.slice(0,60)}`); continue; }
  const comments = thread[1]?.data?.children
    ?.filter(c => c.kind==='t1' && c.data.score>3 && c.data.body?.length>50)
    ?.map(c => ({ body: c.data.body.slice(0,500), score: c.data.score })) ?? [];
  console.log(`  [${post.score}up ${post.num_comments}c] ${post.title.slice(0,55)} -> ${comments.length} comments`);
  evidence.push({ title: post.title, url: 'https://reddit.com'+post.permalink, score: post.score, num_comments: post.num_comments, selftext: post.selftext.slice(0,600), top_comments: comments });
  execSync('ping -n 2 127.0.0.1 > /dev/null 2>&1 || sleep 1');
}

const out = { fetched_at: new Date().toISOString(), total_posts: posts.size, threads: evidence.length, evidence };
writeFileSync('./research/reddit-raw.json', JSON.stringify(out, null, 2));
console.log(`\nSaved: research/reddit-raw.json (${evidence.length} threads)`);
