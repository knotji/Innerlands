import Journey from "@/components/Journey";

// The saved page always opens on the first screen. With answers in the address it waits, out of sight,
// until the journey has read them, so a refresh never flashes the wrong step.
const wait = `if (/[?&]a=/.test(location.search)) document.documentElement.dataset.wait = "";`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: wait }} />
      <Journey />
    </>
  );
}
