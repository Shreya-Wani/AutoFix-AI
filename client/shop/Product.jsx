import { useId } from "react";
export default function Product({ product: p }) {
  const id = useId();
  const fill = (n) => "url(#" + id + n + ")";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 140 120"
      style={{ background: p.bg }}
      className="product"
    >
      <defs>
        {[
          ["dark", "#656776", "#222330", "#090a10"],
          ["light", "#fff", "#fefefe", "#c4c6cd"],
          ["sand", "#fffdf3", "#e6d9c3", "#afa190"],
          ["red", "#ff9373", "#f7654d", "#b93525"],
        ].map(([key, a, b, c]) => (
          <linearGradient key={key} id={id + key} x2="85%" y2="65%">
            <stop stopColor={a} />
            <stop offset=".55" stopColor={b} />
            <stop offset="1" stopColor={c} />
          </linearGradient>
        ))}
        <pattern
          id={id + "mesh"}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="#682015" />
        </pattern>
      </defs>
      <g style={{ filter: "drop-shadow(3px 7px 4px #30273d35)" }}>
        {p.id === "wave" && (
          <g transform="rotate(-22 70 60)">
            <path
              d="M30 72V59C30 1 110 1 110 59V72"
              fill="none"
              stroke="#14151c"
              strokeWidth="10"
            />
            <path
              d="M27 59C27 0 111 0 111 59"
              fill="none"
              stroke={fill("dark")}
              strokeWidth="9"
            />
            {[0, 1].map((n) => (
              <g key={n} transform={n ? "translate(140 0) scale(-1 1)" : ""}>
                <rect
                  x="26"
                  y="48"
                  width="6"
                  height="31"
                  rx="3"
                  fill="#757683"
                />
                <g transform="rotate(-14 38 80)">
                  <rect
                    x="34"
                    y="57"
                    width="20"
                    height="47"
                    rx="10"
                    fill={fill("dark")}
                  />
                  <rect
                    x="21"
                    y="60"
                    width="20"
                    height="41"
                    rx="10"
                    fill={fill("dark")}
                    stroke="#14151c"
                  />
                  <ellipse cx="26" cy="79" rx="7" ry="16" fill={fill("dark")} />
                </g>
              </g>
            ))}
          </g>
        )}
        {p.id === "arc" && (
          <g transform="rotate(29 70 60)">
            <rect x="39" y="14" width="62" height="94" rx="31" fill="#a2a8af" />
            <rect
              x="39"
              y="12"
              width="62"
              height="92"
              rx="31"
              fill={fill("light")}
            />
            <path
              d="M70 12V53M40 51Q70 58 100 51"
              stroke="#c0c2c7"
              fill="none"
            />
            <rect x="66" y="25" width="8" height="19" rx="4" fill="#43434a" />
            <rect x="68" y="26" width="4" height="15" rx="2" fill="#84858a" />
            <path
              d="M65 83L70 78L75 83"
              fill="none"
              stroke="#afb2b7"
              strokeWidth="3"
            />
          </g>
        )}
        {p.id === "type" && (
          <g transform="translate(70 60) rotate(-22) skewX(8) translate(-70 -60)">
            <rect x="11" y="33" width="118" height="58" rx="6" fill="#938673" />
            <rect
              x="11"
              y="30"
              width="118"
              height="57"
              rx="6"
              fill={fill("sand")}
            />
            {Array.from({ length: 50 }, (_, i) => (
              <rect
                key={i}
                x={16 + (i % 10) * 11}
                y={35 + Math.floor(i / 10) * 10}
                width="9.5"
                height="8.5"
                rx="1.6"
                fill={
                  i === 0 ? "#ed835a" : i % 10 === 9 ? "#837b70" : "#fffaf0"
                }
                stroke="#aa9c88"
                strokeWidth=".6"
              />
            ))}
            <rect x="49" y="75" width="42" height="8.5" fill="#fffaf0" rx="2" />
          </g>
        )}
        {p.id === "pod" && (
          <g transform="rotate(15 70 60)">
            <rect
              x="30"
              y="21"
              width="80"
              height="80"
              rx="23"
              fill={fill("red")}
            />
            <circle cx="68" cy="58" r="31" fill={fill("mesh")} />
          </g>
        )}
      </g>
    </svg>
  );
}
