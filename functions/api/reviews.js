// GET /api/reviews: live Google rating and reviews for the business (Cloudflare Pages Function).
//
// Needs a secret named GOOGLE_MAPS_API_KEY in Cloudflare (Settings > Variables and Secrets).
// Without it, or if Google can't be reached, this returns {"live": false} and the page keeps
// the saved reviews from build/content/site.json.
//
// Google's terms don't allow storing reviews, so nothing is cached here. The page only calls
// this when a visitor scrolls near the reviews section.

const PLACE_ID = "ChIJ5RtnRrgL4zoRmZlMfZRrr54";
const FIELDS = "rating,userRatingCount,googleMapsUri,reviews";

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

export async function onRequestGet({ request, env }) {
  // Browsers send this header; it stops other websites from spending the Google quota.
  const from = request.headers.get("Sec-Fetch-Site");
  if (from && from !== "same-origin") return reply({ live: false }, 403);
  if (!env.GOOGLE_MAPS_API_KEY) return reply({ live: false });

  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=en`, {
      headers: { "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": FIELDS },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      console.error("Google Places error", res.status, (await res.text()).slice(0, 500));
      return reply({ live: false });
    }
    const p = await res.json();
    if (!p.rating || !p.userRatingCount) return reply({ live: false });
    return reply({
      live: true,
      rating: p.rating,
      count: p.userRatingCount,
      url: p.googleMapsUri,
      reviews: (p.reviews || []).map((r) => ({
        author: r.authorAttribution?.displayName || "Google user",
        authorUrl: r.authorAttribution?.uri,
        photo: r.authorAttribution?.photoUri,
        rating: r.rating,
        when: r.relativePublishTimeDescription || "",
        text: r.text?.text || r.originalText?.text || "",
        url: r.googleMapsUri,
      })),
    });
  } catch (err) {
    console.error("Google Places request failed", String(err));
    return reply({ live: false });
  }
}
