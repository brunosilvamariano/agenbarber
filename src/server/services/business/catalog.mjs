import { listServices } from "./services.mjs";
import { listBarbers } from "./barbers.mjs";
import { listClients } from "./clients.mjs";
export async function businessCatalog(user) {
  return {
    services: await listServices(user),
    barbers: await listBarbers(user),
    clients: await listClients(user),
  };
}
