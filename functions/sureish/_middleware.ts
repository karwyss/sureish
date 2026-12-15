import { cardQuery, parseCard } from "../../src/server/og-card";

/** Points og:image and twitter:image at the score card when a shared link carries n, s and m. */
export const onRequestGet: PagesFunction = async ({ request, next }) => {
  const url = new URL(request.url);
  const response = await next();
  const card = parseCard(url.searchParams);
  const isHtml = response.headers.get("content-type")?.includes("text/html");
  if (!card || !isHtml || !/^\/sureish\/?$/.test(url.pathname)) return response;

  const image = `${url.origin}/og?${cardQuery(card)}`;
  const set = {
    element(e: Element) {
      e.setAttribute("content", image);
    },
  };
  return new HTMLRewriter()
    .on('meta[property="og:image"]', set)
    .on('meta[name="twitter:image"]', set)
    .transform(response);
};
