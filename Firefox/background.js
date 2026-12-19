const api = typeof browser !== "undefined" ? browser : chrome;

api.contextMenus.create({
  id: "cleanYouTubeLink",
  title: "Copy Clean YouTube Link",
  contexts: ["link"],
  targetUrlPatterns: [
    "*://www.youtube.com/*",
    "*://m.youtube.com/*",
    "*://youtu.be/*"
  ]
});

function extractVideoId(urlObj) {
  const v = urlObj.searchParams.get("v");
  if (v) return v;

  if (urlObj.hostname === "youtu.be") {
    const id = urlObj.pathname.replace(/^\/+/, "").split("/")[0];
    return id || null;
  }

  const shortsMatch = urlObj.pathname.match(/^\/shorts\/([^/?#]+)/);
  if (shortsMatch) return shortsMatch[1];

  return null;
}

function normalizeTimestamp(raw) {
  if (!raw) return null;
  return /^\d+$/.test(raw) ? `${raw}s` : raw;
}

function buildCleanUrl(linkUrl, settings) {
  let urlObj;
  try {
    urlObj = new URL(linkUrl);
  } catch {
    return null;
  }

  const videoId = extractVideoId(urlObj);
  if (!videoId) return null;

  const includeTimestamp = settings.includeTimestamp ?? true;
  const includePlaylist = settings.includePlaylist ?? true;
  const shortenLink = settings.shortenLink ?? true;

  const timestamp = urlObj.searchParams.get("t") || urlObj.searchParams.get("start");
  const playlistId = urlObj.searchParams.get("list");
  const playlistIndex = urlObj.searchParams.get("index");
  const normTs = normalizeTimestamp(timestamp);

  if (shortenLink) {
    let cleanUrl = `https://youtu.be/${videoId}`;
    if (includeTimestamp && normTs) {
      cleanUrl += `?t=${encodeURIComponent(normTs)}`;
    }
    return cleanUrl;
  }

  const params = new URLSearchParams({ v: videoId });
  if (includeTimestamp && normTs) {
    params.set("t", normTs);
  }
  if (includePlaylist && playlistId) {
    params.set("list", playlistId);
    if (playlistIndex) {
      params.set("index", playlistIndex);
    }
  }
  return `https://www.youtube.com/watch?${params.toString()}`;
}

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "cleanYouTubeLink" || !info.linkUrl) return;
  if (!tab || typeof tab.id !== "number") return;

  api.storage.sync
    .get(["includeTimestamp", "includePlaylist", "shortenLink"])
    .then((settings) => {
      const cleanUrl = buildCleanUrl(info.linkUrl, settings);
      if (!cleanUrl) return;

      const payload = JSON.stringify({
        originalUrl: info.linkUrl,
        cleanUrl
      });

      const code = `
        (() => {
          const data = ${payload};
          console.log(
            "%c[Youtube Link Cleaner] %cOriginal URL: %c" + data.originalUrl,
            "color: pink", "color: red; font-weight: bold;", "color: white;"
          );
          console.log(
            "%c[Youtube Link Cleaner] %cCleaned URL: %c" + data.cleanUrl,
            "color: pink", "color: green; font-weight: bold;", "color: white;"
          );

          const copyFallback = (text) => {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            try { document.execCommand("copy"); } catch (_) {}
            ta.remove();
          };

          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(data.cleanUrl).catch(() => copyFallback(data.cleanUrl));
          } else {
            copyFallback(data.cleanUrl);
          }
        })();
      `;

      return api.tabs.executeScript(tab.id, { code });
    })
    .catch((err) => {
      console.error("Failed to clean/copy YouTube link:", err);
    });
});