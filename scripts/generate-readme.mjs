import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GITHUB_USERNAME || "forayzisium";
const TOKEN = process.env.GITHUB_TOKEN;

// এখানে আপনার পছন্দের ৪টি রিপোজিটরির নাম লিখুন (যেগুলো MOON 01 - MOON 04 এ দেখাতে চান)
// ফাঁকা রাখলে বা ৪টির কম দিলে বাকিগুলো অটোমেটিক আপনার সর্বশেষ পুশ করা রিপো থেকে নেবে
const FEATURED_REPOS = [
  "Secure-Room-Booking",
  "bajaw",
  "Will-Box",
  "student-course-mang",
];

if (!TOKEN) {
  console.error("Missing GITHUB_TOKEN environment variable.");
  process.exit(1);
}

const LANG_META = {
  TypeScript: { color: "#3178c6", badge: "TS", text: "#ffffff" },
  JavaScript: { color: "#f1e05a", badge: "JS", text: "#0f172a" },
  HTML: { color: "#e34c26", badge: "5", text: "#ffffff" },
  CSS: { color: "#663399", badge: "3", text: "#ffffff" },
  Solidity: { color: "#8c6239", badge: "♦", text: "#ffffff" },
  Python: { color: "#3572A5", badge: "PY", text: "#ffffff" },
  "C++": { color: "#f34b7d", badge: "C++", text: "#ffffff" },
  C: { color: "#555555", badge: "C", text: "#ffffff" },
  Shell: { color: "#89e051", badge: "SH", text: "#0f172a" },
};

const escapeXml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function wrapText(text, maxChars = 62) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length <= maxChars) {
      current = (current + " " + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

async function fetchGitHubData() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        login
        name
        bio
        location
        avatarUrl(size: 200)
        followers { totalCount }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) {
          totalCount
          nodes {
            name
            description
            stargazerCount
            forkCount
            isPrivate
            pushedAt
            primaryLanguage { name color }
            languages(first: 8, orderBy: {field: SIZE, direction: DESC}) {
              edges {
                size
                node { name color }
              }
            }
          }
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  const json = await res.json();
  if (json.errors) {
    throw new Error(JSON.stringify(json.errors));
  }
  return json.data.user;
}

async function fetchAvatarBase64(url) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  const contentType = res.headers.get("content-type") || "image/png";
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

function generateStars(count, width, height, seed = 42) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  let stars = "";
  for (let i = 0; i < count; i++) {
    const x = Math.round(rand() * width);
    const y = Math.round(rand() * height);
    const r = (rand() * 0.9 + 0.35).toFixed(2);
    const op = (rand() * 0.45 + 0.15).toFixed(2);
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#94a3b8" opacity="${op}" />`;
  }
  return stars;
}

function renderLangIcon(name, x, y, size = 16) {
  const meta = LANG_META[name] || {
    color: "#38bdf8",
    badge: name.slice(0, 2).toUpperCase(),
    text: "#ffffff",
  };
  const half = size / 2;
  const fontSize = meta.badge.length > 2 ? size * 0.42 : size * 0.56;
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="${-half}" y="${-half}" width="${size}" height="${size}" rx="${Math.round(size * 0.24)}" fill="${meta.color}" />
      <text x="0" y="${Math.round(fontSize * 0.36)}" text-anchor="middle" fill="${meta.text}" font-family="system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="800">${escapeXml(meta.badge)}</text>
    </g>`;
}

function computeStats(user) {
  const publicRepos = user.repositories.nodes.filter((r) => !r.isPrivate);
  const projectRepos = publicRepos.filter(
    (r) => r.name.toLowerCase() !== USERNAME.toLowerCase()
  );
  const totalStars = publicRepos.reduce((acc, r) => acc + r.stargazerCount, 0);

  // Pick custom FEATURED_REPOS first (case-insensitive), then fill remaining with recent projects
  const chosenMoons = [];
  const usedNames = new Set();

  for (const wanted of FEATURED_REPOS) {
    const match = publicRepos.find(
      (r) => r.name.toLowerCase() === wanted.toLowerCase()
    );
    if (match && !usedNames.has(match.name.toLowerCase())) {
      chosenMoons.push(match);
      usedNames.add(match.name.toLowerCase());
    }
  }

  for (const repo of projectRepos) {
    if (chosenMoons.length >= 4) break;
    if (!usedNames.has(repo.name.toLowerCase())) {
      chosenMoons.push(repo);
      usedNames.add(repo.name.toLowerCase());
    }
  }

  const langMap = new Map();
  for (const repo of publicRepos) {
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const meta = LANG_META[name] || {
        color: edge.node.color || "#38bdf8",
        badge: name.slice(0, 2).toUpperCase(),
        text: "#ffffff",
      };
      const prev = langMap.get(name) || { name, size: 0, ...meta };
      prev.size += edge.size;
      langMap.set(name, prev);
    }
  }

  const sortedLangs = [...langMap.values()].sort((a, b) => b.size - a.size);
  const totalBytes = sortedLangs.reduce((acc, l) => acc + l.size, 0) || 1;
  const topLangs = sortedLangs.slice(0, 5).map((l) => ({
    ...l,
    pct: Math.max(1, Math.round((l.size / totalBytes) * 100)),
  }));

  const allWeeks = user.contributionsCollection.contributionCalendar.weeks;
  const recentWeeks = allWeeks.slice(-26);
  const allDays = allWeeks.flatMap((w) => w.contributionDays);

  let longestStreak = 0;
  let tempStreak = 0;
  for (const d of allDays) {
    if (d.contributionCount > 0) {
      tempStreak++;
      if (tempStreak > longestStreak) longestStreak = tempStreak;
    } else {
      tempStreak = 0;
    }
  }

  let currentStreak = 0;
  for (let i = allDays.length - 1; i >= 0; i--) {
    if (allDays[i].contributionCount > 0) {
      currentStreak++;
    } else if (i < allDays.length - 1) {
      break;
    }
  }

  return {
    publicRepos,
    projectRepos,
    chosenMoons,
    latestProject: projectRepos[0]?.name || "Secure-Room-Booking",
    secondProject: projectRepos[1]?.name || "bajaw",
    thirdProject: projectRepos[2]?.name || "Will-Box",
    totalRepos: user.repositories.totalCount,
    totalStars,
    followers: user.followers.totalCount,
    topLangs,
    recentWeeks,
    totalContributions:
      user.contributionsCollection.contributionCalendar.totalContributions,
    longestStreak,
    currentStreak,
  };
}

function buildSolarOrbitsSVG(user, stats, avatarDataUri) {
  const W = 860;
  const H = 450;
  const cx = W / 2;
  const cy = H / 2 + 8;
  const tilt = -22;

  const orbitConfigs = [
    { rx: 92, ry: 34, dur: 16, offset: 3 },
    { rx: 145, ry: 54, dur: 23, offset: 11 },
    { rx: 205, ry: 76, dur: 31, offset: 19 },
    { rx: 270, ry: 100, dur: 40, offset: 7 },
    { rx: 338, ry: 124, dur: 50, offset: 29 },
  ];

  const ringsAndPlanets = stats.topLangs
    .map((lang, idx) => {
      const cfg = orbitConfigs[idx] || { rx: 340, ry: 125, dur: 50, offset: 0 };
      // Proportional planet size based on language percentage
      const iconSize = Math.max(13, Math.min(26, Math.round(13 + (lang.pct / 100) * 14)));
      const ellipsePath = `M ${cfg.rx},0 A ${cfg.rx},${cfg.ry} 0 1,0 ${-cfg.rx},0 A ${cfg.rx},${cfg.ry} 0 1,0 ${cfg.rx},0`;

      return `
      <g transform="translate(${cx}, ${cy}) rotate(${tilt})">
        <ellipse cx="0" cy="0" rx="${cfg.rx}" ry="${cfg.ry}" fill="none" stroke="#1e293b" stroke-width="1" stroke-dasharray="2.5 4.5" />
        <g>
          <animateMotion dur="${cfg.dur}s" begin="-${cfg.offset}s" repeatCount="indefinite" path="${ellipsePath}" />
          <g transform="rotate(${-tilt})">
            <circle cx="0" cy="0" r="${Math.round(iconSize * 0.85)}" fill="${lang.color}" opacity="0.22" />
            ${renderLangIcon(lang.name, 0, 0, iconSize)}
            <text x="0" y="${Math.round(iconSize / 2) + 12}" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9">${escapeXml(lang.name.toLowerCase())} ${lang.pct}%</text>
          </g>
        </g>
      </g>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.65" />
      <stop offset="55%" stop-color="#d97706" stop-opacity="0.2" />
      <stop offset="100%" stop-color="#07090e" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="cometGrad1" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="cometGrad2" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9" />
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
    </linearGradient>
    <clipPath id="avatarClip">
      <circle cx="${cx}" cy="${cy}" r="25" />
    </clipPath>
  </defs>

  <rect width="${W}" height="${H}" rx="14" fill="#07090e" stroke="#1a202c" stroke-width="1" />
  ${generateStars(90, W, H, 101)}

  <!-- Top Left Header -->
  <text x="24" y="28" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.5">SOLAR SYSTEM · @${escapeXml(user.login.toUpperCase())}</text>

  <!-- Smooth Grazing Comet 1 (Top-Right to Left, parallel to -22deg orbital plane) -->
  <g>
    <animateMotion dur="14s" repeatCount="indefinite" path="M 820,45 L 40,210" />
    <animate attributeName="opacity" values="0;0.95;0.95;0" keyTimes="0;0.12;0.85;1" dur="14s" repeatCount="indefinite" />
    <line x1="0" y1="0" x2="64" y2="-13.5" stroke="url(#cometGrad1)" stroke-width="1.4" />
    <circle cx="0" cy="0" r="2.3" fill="#ffffff" />
    <text x="68" y="-12" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9">${escapeXml(stats.latestProject)}</text>
  </g>

  <!-- Smooth Grazing Comet 2 (Bottom-Left to Right, parallel to -22deg orbital plane) -->
  <g>
    <animateMotion dur="18s" begin="-8s" repeatCount="indefinite" path="M 40,400 L 820,235" />
    <animate attributeName="opacity" values="0;0.9;0.9;0" keyTimes="0;0.12;0.85;1" dur="18s" begin="-8s" repeatCount="indefinite" />
    <line x1="0" y1="0" x2="-60" y2="12.7" stroke="url(#cometGrad2)" stroke-width="1.3" />
    <circle cx="0" cy="0" r="2.1" fill="#e2e8f0" />
    <text x="-65" y="15" text-anchor="end" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9">${escapeXml(stats.secondProject)}</text>
  </g>

  <!-- Tilted Orbits & Revolving Planets -->
  ${ringsAndPlanets}

  <!-- Central Sun -->
  <circle cx="${cx}" cy="${cy}" r="68" fill="url(#sunGlow)">
    <animate attributeName="r" values="64;74;64" dur="5s" repeatCount="indefinite" />
  </circle>
  <circle cx="${cx}" cy="${cy}" r="27" fill="none" stroke="#f59e0b" stroke-width="2" />
  <image href="${avatarDataUri}" x="${cx - 25}" y="${cy - 25}" width="50" height="50" clip-path="url(#avatarClip)" preserveAspectRatio="xMidYMid slice" />
  <text x="${cx}" y="${cy - 34}" text-anchor="middle" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9.5">${escapeXml(user.login)}</text>

  <!-- Bottom Legend -->
  <text x="24" y="${H - 16}" fill="#475569" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9">github.com/${escapeXml(user.login)}</text>
  <text x="${W - 24}" y="${H - 16}" text-anchor="end" fill="#475569" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9">planets = languages · moons = repos · comets = recent pushes</text>
</svg>`;
}

function buildSunCardSVG(user, stats, avatarDataUri) {
  const W = 860;
  const H = 175;
  const baseBio = user.bio ? user.bio.replace(/\.$/, "") : "Do Hard Work For Your Goal";
  const fullStatus = `${baseBio}. Working on ${stats.latestProject} right now.`;
  const bioLines = wrapText(fullStatus, 62);
  const loc = user.location || "Dhaka, Bangladesh";

  const bioSvg = bioLines
    .map(
      (line, idx) =>
        `<text x="28" y="${96 + idx * 19}" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="13.5">${escapeXml(line)}</text>`
    )
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="sunCardGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#07090e" stop-opacity="0" />
    </radialGradient>
    <clipPath id="sunAvatarClip">
      <circle cx="${W - 88}" cy="${H / 2}" r="42" />
    </clipPath>
  </defs>

  <rect width="${W}" height="${H}" rx="14" fill="#07090e" stroke="#1a202c" stroke-width="1" />
  ${generateStars(35, W, H, 202)}

  <text x="28" y="34" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.5">THE SUN</text>
  <text x="28" y="68" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="800">${escapeXml(user.login)}</text>
  ${bioSvg}
  <text x="28" y="148" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">📍 ${escapeXml(loc)}   ·   👥 ${stats.followers} followers   ·   📦 ${stats.totalRepos} repositories   ·   ★ ${stats.totalStars} stars</text>

  <circle cx="${W - 88}" cy="${H / 2}" r="66" fill="url(#sunCardGlow)" />
  <circle cx="${W - 88}" cy="${H / 2}" r="44" fill="none" stroke="#f59e0b" stroke-width="2.5" />
  <image href="${avatarDataUri}" x="${W - 130}" y="${H / 2 - 42}" width="84" height="84" clip-path="url(#sunAvatarClip)" preserveAspectRatio="xMidYMid slice" />
</svg>`;
}

function buildMoonsGridSVG(stats) {
  const W = 860;
  const cardW = 420;
  const cardH = 148;
  const gap = 20;
  const H = cardH * 2 + gap;

  const featured = [...stats.chosenMoons];
  while (featured.length < 4) {
    featured.push({
      name: "upcoming-project",
      description: "A project in progress.",
      stargazerCount: 0,
      forkCount: 0,
      primaryLanguage: { name: "TypeScript", color: "#3178c6" },
    });
  }

  const cards = featured
    .map((repo, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = col * (cardW + gap);
      const y = row * (cardH + gap);
      const langName = repo.primaryLanguage?.name || "Markdown";
      const meta = LANG_META[langName] || {
        color: repo.primaryLanguage?.color || "#64748b",
      };
      const desc = repo.description || "A project in progress.";

      return `
      <g transform="translate(${x}, ${y})">
        <rect width="${cardW}" height="${cardH}" rx="14" fill="#07090e" stroke="#1a202c" stroke-width="1" />
        ${generateStars(16, cardW, cardH, 300 + i)}
        <text x="24" y="30" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.5">MOON 0${i + 1}</text>
        <circle cx="${cardW - 30}" cy="28" r="7" fill="${meta.color}" />
        <ellipse cx="${cardW - 30}" cy="28" rx="13" ry="4" transform="rotate(-20 ${cardW - 30} 28)" fill="none" stroke="${meta.color}" stroke-width="1.2" opacity="0.85" />
        <text x="24" y="60" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="700">${escapeXml(repo.name)}</text>
        <text x="24" y="84" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="12">${escapeXml(desc.slice(0, 54))}</text>
        <text x="24" y="124" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">★ ${repo.stargazerCount}   ⑂ ${repo.forkCount}</text>
        ${repo.primaryLanguage ? `${renderLangIcon(langName, 102, 120, 13)}<text x="114" y="124" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">${escapeXml(langName.toLowerCase())}</text>` : ""}
      </g>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  ${cards}
</svg>`;
}

function buildPlanetsCardSVG(stats) {
  const W = 860;
  const H = 225;
  const barX = 210;
  const barMaxW = 550;

  const rows = stats.topLangs
    .map((lang, i) => {
      const y = 66 + i * 32;
      const fillW = Math.max(10, Math.round((lang.pct / 100) * barMaxW));
      return `
      <g>
        ${renderLangIcon(lang.name, 36, y - 4, 17)}
        <text x="54" y="${y}" fill="#e2e8f0" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600">${escapeXml(lang.name)}</text>
        <rect x="${barX}" y="${y - 10}" width="${barMaxW}" height="10" rx="5" fill="#131824" />
        <rect x="${barX}" y="${y - 10}" width="${fillW}" height="10" rx="5" fill="${lang.color}" />
        <text x="${W - 28}" y="${y}" text-anchor="end" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11">${lang.pct}%</text>
      </g>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" rx="14" fill="#07090e" stroke="#1a202c" stroke-width="1" />
  ${generateStars(30, W, H, 404)}
  <text x="28" y="32" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.5">PLANETS</text>
  ${rows}
</svg>`;
}

function buildOrbitLogSVG(stats) {
  const W = 860;
  const H = 195;
  const startX = 28;
  const startY = 54;
  const cell = 13;
  const gap = 4;

  const getCellColor = (count) => {
    if (count === 0) return "#131824";
    if (count <= 2) return "#1e3a8a";
    if (count <= 5) return "#2563eb";
    if (count <= 9) return "#3b82f6";
    return "#f59e0b";
  };

  let grid = "";
  stats.recentWeeks.forEach((week, wIdx) => {
    week.contributionDays.forEach((day, dIdx) => {
      const x = startX + wIdx * (cell + gap);
      const y = startY + dIdx * (cell + gap);
      const fill = getCellColor(day.contributionCount);
      grid += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${fill}" />`;
    });
  });

  const statsX = 530;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" rx="14" fill="#07090e" stroke="#1a202c" stroke-width="1" />
  ${generateStars(25, W, H, 505)}
  <text x="28" y="32" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.5">ORBIT LOG · 26 WEEKS</text>

  ${grid}

  <text x="${statsX}" y="58" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9" letter-spacing="1.2">DAYS IN ORBIT</text>
  <text x="${statsX}" y="77" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700">${stats.currentStreak} day${stats.currentStreak === 1 ? "" : "s"}</text>

  <text x="${statsX}" y="106" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9" letter-spacing="1.2">LONGEST ORBIT</text>
  <text x="${statsX}" y="125" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700">${stats.longestStreak} day${stats.longestStreak === 1 ? "" : "s"}</text>

  <text x="${statsX}" y="154" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="9" letter-spacing="1.2">REVOLUTIONS THIS YEAR</text>
  <text x="${statsX}" y="173" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700">${stats.totalContributions}</text>
</svg>`;
}

async function main() {
  const user = await fetchGitHubData();
  const avatarDataUri = await fetchAvatarBase64(user.avatarUrl);
  const stats = computeStats(user);

  const outDir = path.join(process.cwd(), "assets");
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, "solar-orbits.svg"),
    buildSolarOrbitsSVG(user, stats, avatarDataUri)
  );
  fs.writeFileSync(
    path.join(outDir, "sun-card.svg"),
    buildSunCardSVG(user, stats, avatarDataUri)
  );
  fs.writeFileSync(path.join(outDir, "moons-grid.svg"), buildMoonsGridSVG(stats));
  fs.writeFileSync(
    path.join(outDir, "planets-languages.svg"),
    buildPlanetsCardSVG(stats)
  );
  fs.writeFileSync(path.join(outDir, "orbit-log.svg"), buildOrbitLogSVG(stats));

  console.log("Generated all Solar System SVG cards successfully.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});