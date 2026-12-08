// A drawn wall with frames, for places without a photo yet (cards never look empty).
const WALLS = [["#E9DCC4", "#C65A2E", "#1F3A5F", "#DCE8DF"], ["#DCE3DC", "#1F3A5F", "#E9DFC4", "#3E6B4B"], ["#EFE3E3", "#2E3C5A", "#F2A900", "#E9DFC4"]];
/** No photo yet: a drawn wall with frames, so the card never looks empty. */
export function WallArt({ seed }: { seed: string }) {
  const w = WALLS[seed.charCodeAt(seed.length - 1) % WALLS.length];
  return (
    <span aria-hidden className="relative block h-full w-full" style={{ background: w[0] }}>
      <span className="absolute inset-x-0 bottom-0 h-1/4" style={{ background: "#B89B74" }} />
      <span className="absolute inset-x-[12%] bottom-[27%] h-1.5 rounded-sm" style={{ background: "#6B5038" }} />
      {[w[1], w[2], w[3]].map((c, i) => (
        <span key={i} className="absolute top-[14%] grid h-[42%] w-[20%] place-items-center border-[3px]" style={{ left: `${14 + i * 27}%`, borderColor: "#3A3128", background: i === 1 ? c : "#F4EDE0" }}>
          <span className="h-1/3 w-1/2" style={{ background: i === 1 ? "#F0B23E" : c }} />
        </span>
      ))}
    </span>
  );
}

