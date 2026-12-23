// Den gamle adressen, ship-it.grensesnitt-games.workers.dev, sender alle videre til spillet.
import { DurableObject } from 'cloudflare:workers';

const HOME = 'https://half-to-the-sea.grensesnitt-games.workers.dev';

// Framgangen fra den gamle adressen ligger i denne klassen. Den må finnes for at Cloudflare skal beholde dataene.
export class GameRoom extends DurableObject {}

export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    return Response.redirect(HOME + pathname + search, 302);
  },
};
