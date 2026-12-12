import { AgendaPage } from "@/features/agenda/components/agenda-page";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string | string[] }>;
}) {
  const { dia } = await searchParams;
  const initialDate =
    typeof dia === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(dia) &&
    Number.isFinite(Date.parse(dia + "T12:00:00Z")) &&
    new Date(dia + "T12:00:00Z").toISOString().slice(0, 10) === dia
      ? dia
      : undefined;
  return <AgendaPage key={initialDate || "today"} initialDate={initialDate} />;
}
