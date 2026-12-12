import { labels } from "@/lib/format";
export function Badge({ status }: { status: string }) {
  return (
    <span className={"badge " + status}>
      <i />
      {labels[status] || status}
    </span>
  );
}
