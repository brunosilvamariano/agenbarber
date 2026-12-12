import { Store } from "lucide-react";
export function Empty({
  text,
  title = "Tudo organizado por aqui.",
}: {
  text: string;
  title?: string;
}) {
  return (
    <div className="empty">
      <span>
        <Store size={25} />
      </span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
