import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "../components/handfx/Stage";
import {
  Footer,
  HowSection,
  WorldsSection,
  PrivacySection,
} from "../components/handfx/Sections";

export const Route = createFileRoute("/")({
  // The home page inherits title/description/og from app-meta.json via the
  // root route head.
  component: Index,
});

function Index() {
  const startFromFooter = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.dispatchEvent(new CustomEvent("handfx:start"));
  };

  return (
    <main className="bg-[#0B0F0E] text-[#ECEAE4] antialiased">
      <section className="relative h-dvh min-h-[560px] w-full">
        <Stage />
      </section>
      <WorldsSection />
      <HowSection />
      <PrivacySection />
      <Footer onStart={startFromFooter} />
    </main>
  );
}
