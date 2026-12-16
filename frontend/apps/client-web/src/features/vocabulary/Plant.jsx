import { useId } from "react";

const stems = [
  null,
  "M70 108 Q68 92 71 86",
  "M70 108 Q65 89 72 73",
  "M70 108 Q66 83 73 59",
  "M70 108 Q66 80 73 53",
  "M70 108 Q66 78 73 49",
  "M70 108 Q66 75 73 45",
  "M70 108 Q65 62 89 64",
];
const leavesBySize = [
  [],
  [[70, 103, -.42], [70, 98, .38]],
  [[69, 103, -.64], [70, 96, .59]],
  [[69, 104, -.91], [69, 97, .8], [70, 87, -.53]],
];
const petalTones = {
  coral: ["#ffd1cc", "#f98391", "#b83758"],
  amber: ["#ffeb9a", "#ffbf4f", "#be6c20"],
  wilted: ["#e2c080", "#c99654", "#8d6040"],
};

export default function Plant({ level = 2, large = false, potId }) {
  const id = useId();
  const wilted = level === 7;
  const petals = petalTones[wilted ? "wilted" : potId % 2 === 0 ? "amber" : "coral"];
  const flowerAt = wilted ? "translate(97 52) rotate(35)" : level === 5 ? "translate(73 39) scale(.83)" : "translate(73 35)";
  const leaves = wilted ? [[69, 102, -.69], [73, 89, .62]] : leavesBySize[Math.min(level, 3)] ?? [];
  const paint = (name) => `url(#${id}-${name})`;

  return (
    <span aria-hidden="true" className={"plant" + (large ? " large" : "")}>
      <svg viewBox="0 0 140 160" width="100%" height="100%">
        <defs>
          <linearGradient id={id + "-clay"} x2="100%" y2="14%">
            <stop stopColor="#a4562e" />
            <stop offset=".26" stopColor="#df9561" />
            <stop offset=".55" stopColor="#bf6939" />
            <stop offset="1" stopColor="#874322" />
          </linearGradient>
          <linearGradient id={id + "-rim"} x2="12%" y2="100%">
            <stop stopColor="#f2b382" />
            <stop offset=".48" stopColor="#d3804d" />
            <stop offset="1" stopColor="#a6532d" />
          </linearGradient>
          <radialGradient id={id + "-soil"} cx="48%" cy="32%">
            <stop stopColor="#845337" />
            <stop offset="1" stopColor="#52301e" />
          </radialGradient>
          <linearGradient id={id + "-leaf"} x1="48%" x2="80%" y2="100%">
            <stop stopColor={wilted ? "#b6aa60" : "#b3dc75"} />
            <stop offset=".46" stopColor={wilted ? "#8d8b49" : "#7caf47"} />
            <stop offset="1" stopColor={wilted ? "#6e6e37" : "#3e7b35"} />
          </linearGradient>
          <linearGradient id={id + "-petal"} x1="9%" y1="6%" x2="78%" y2="100%">
            <stop stopColor={petals[0]} />
            <stop offset=".48" stopColor={petals[1]} />
            <stop offset="1" stopColor={petals[2]} />
          </linearGradient>
          <linearGradient id={id + "-petal-back"} x2="55%" y2="100%">
            <stop stopColor={petals[1]} />
            <stop offset="1" stopColor={petals[2]} />
          </linearGradient>
        </defs>

        <ellipse cx="70" cy="148" rx="33" ry="5.5" fill="#704821" opacity=".13" />
        <ellipse cx="70" cy="146" rx="24" ry="3.5" fill="#704821" opacity=".15" />
        <path d="M46 108H94L88 139Q86 146 80 146H60Q54 146 52 139Z" fill={paint("clay")} />
        <path d="M53 117Q55 130 58 137" stroke="#ffd0a3" strokeWidth="3" strokeLinecap="round" opacity=".45" fill="none" />
        <ellipse cx="70" cy="107" rx="29" ry="9" fill={paint("rim")} />
        <ellipse cx="70" cy="106" rx="23.5" ry="5.8" fill={paint("soil")} />
        <path d="m53 105 3-1m6 4 2-1m12-3 3 1m5 2 2-1" stroke="#c58a59" strokeWidth="1.3" strokeLinecap="round" opacity=".55" />

        {level === 0 ? (
          <g transform="translate(68 101) rotate(22)">
            <path d="M0-8C-9-6-7 4 0 6C7 4 9-6 0-8Z" fill="#946042" />
            <path d="M-2-6Q-6-3-4 2" stroke="#e0a578" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
        ) : (
          <g>
            <path d={stems[level]} stroke={wilted ? "#827e46" : "#58883b"} strokeWidth="4.5" strokeLinecap="round" fill="none" />
            {leaves.map(([x, y, size]) => (
              <g key={y} transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
                <path d="M0 0C4-14 15-33 26-35C29-19 17-5 0 0Z" fill={paint("leaf")} />
                <path d="M4-4Q15-16 22-29" stroke="#e6ef9c" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".58" />
              </g>
            ))}
            {level === 4 && (
              <g transform="translate(73 47)">
                <path d="M0 10C-14 5-12-8 0-20C12-8 14 5 0 10Z" fill={paint("petal")} />
                <path d="M0 11C-6 8-12 4-12-3Q-4-1 0 6Q4-1 12-3C12 4 6 9 0 11Z" fill={paint("leaf")} />
                <path d="M-6-3Q-5-9-1-13" stroke="#fff2dd" strokeLinecap="round" strokeWidth="1.7" fill="none" opacity=".62" />
              </g>
            )}
            {level >= 5 && (
              <g transform={flowerAt}>
                <path d="M0-21C-12-13-16 4 0 12C16 4 12-13 0-21Z" fill={paint("petal-back")} />
                <path d="M14-15C22-2 16 14 0 14C1 2 5-10 14-15Z" fill={paint("petal-back")} />
                <path d="M-16-17C-9-15-3-8 0-3C4-10 11-14 18-16C19 4 12 15 0 15C-13 15-20 2-16-17Z" fill={paint("petal")} />
                <path d="M-12-11Q-12-2-8 3" stroke="#fff8eb" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".66" />
                <path d="M0-3Q3 3 0 9" stroke={petals[2]} strokeWidth="1.35" strokeLinecap="round" fill="none" opacity=".35" />
              </g>
            )}
          </g>
        )}
        <path d="M41 107Q50 113 70 113T99 107L98 112Q95 120 70 120T42 112Z" fill={paint("rim")} />
        <path d="M44 111Q52 114 63 115" stroke="#ffe0b3" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".7" />
      </svg>
    </span>
  );
}
