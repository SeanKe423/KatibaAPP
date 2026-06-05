import KatibaApp from "@/components/KatibaApp";
import { DAILY_FACTS, FAQS } from "@/lib/constitution-data";
import { getChapters } from "@/lib/constitution-service";
import { Analytics } from '@vercel/analytics/next'; 

export default async function Home() {
  const chapters = await getChapters();

  // Pick today's fact
  const factIndex = new Date().getDate() % DAILY_FACTS.length;
  const dailyFact = DAILY_FACTS[factIndex];

  return (
    <main className="katiba-page-wrap">
      <KatibaApp
        chapters={chapters}
        dailyFact={dailyFact}
        faqs={FAQS}
      /> <Analytics />
    </main>
  );
}
