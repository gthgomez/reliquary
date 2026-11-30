import lantern from "./art/lantern.png";

export function LanternIcon() {
  return <img className="lantern-icon" src={lantern} alt="" width="24" height="28" draggable={false} />;
}

const destinationMarks = {
  Party: "M12 2.5 21 6v6c0 4.4-4.5 7.5-9 9.5-4.5-2-9-5.1-9-9.5V6l9-3.5Z M7 9l3.2 1.5L12 7l1.8 3.5L17 9l-1.5 5.2L12 17l-3.5-2.8L7 9Z",
  Pack: "M8 7V5a4 4 0 0 1 8 0v2 M5 7h14l2 10-2 3H5l-2-3L5 7Z M5 7l2 6h10l2-6 M10 13v3h4v-3",
  Reliquary: "M5 4h14v15H6a2 2 0 0 1 0-4h13 M6 4C4 4 4 5 4 6v11 M16 19v3l-2-1-2 1v-3 M12 6.5 15 10l-3 3.5L9 10l3-3.5Z",
  Chronicle: "M7 3h11l2 2v12H9l-2-2V3Z M6 7H4v13h12v-3 M10 8h6 M10 11h6 M10 14h4 M17 3v3h3",
  Storage: "M3 10V7l4-3h10l4 3v3 M3 10h18v9H3v-9Z M11 10v4h2v-4 M7 5v5 M17 5v5",
  Settings: "M4 19 14 9 M13 8l-1-3 2-2 2 3 3-1 2 2-3 3-3 1-2-3Z M5 6l2-2 12 12v3h-3L4 7l1-1Z",
  Save: "M12 3l3 2 3-1 1 4 2 2-2 3-1 3-3 1-3 2-3-2-3-1-1-3-2-3 2-2 1-4 3 1 3-2Z M8.5 10.5l2.5 2.5 4.5-5 M8 18l-1 3 3-1 M16 18l1 3-3-1",
  Export: "M4 14v5h16v-5 M12 4v10 M8 8l4-4 4 4",
  Import: "M4 14v5h16v-5 M12 4v10 M8 10l4 4 4-4",
  Sound: "M3 9h4l5-4v14l-5-4H3V9Z M16 9c2 1.7 2 4.3 0 6 M18 5c4.5 3.8 4.5 10.2 0 14",
} as const;

export function LanternDestinationIcon({ destination }: { destination: keyof typeof destinationMarks }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d={destinationMarks[destination]} />
    </svg>
  );
}
