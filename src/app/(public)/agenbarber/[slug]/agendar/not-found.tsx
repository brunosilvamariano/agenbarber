import Link from "next/link";
import { CalendarX2 } from "lucide-react";
export default function NotFound() {
  return (
    <main className="loading">
      <CalendarX2 size={42} color="#3659e3" />
      <h1>Não encontramos este agendamento.</h1>
      <p>Confira o link que recebeu da barbearia.</p>
      <Link className="secondary" href="/entrar">
        Acesso da barbearia
      </Link>
    </main>
  );
}
