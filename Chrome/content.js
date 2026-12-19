if (!window.__ytLinkCleanerListenerAttached) {
    window.__ytLinkCleanerListenerAttached = true;
    window.isProcessing = false;

    function fallbackCopy(text) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok ? Promise.resolve() : Promise.reject(new Error("execCommand copy failed"));
    }

    chrome.runtime.onMessage.addListener((request) => {
        if (request?.action !== "copyUrl" || !request.cleanUrl) return;
        if (window.isProcessing) return;

        window.isProcessing = true;
        const originalUrl = request.originalUrl || request.cleanUrl;
        const cleanUrl = request.cleanUrl;

        console.log(
            "%c[Youtube Link Cleaner] %cOriginal URL: %c" + originalUrl,
            "color: pink",
            "color: red; font-weight: bold;",
            "color: white;"
        );

        const copyPromise = navigator.clipboard?.writeText
            ? navigator.clipboard.writeText(cleanUrl).catch(() => fallbackCopy(cleanUrl))
            : fallbackCopy(cleanUrl);

        copyPromise
            .then(() => {
                console.log(
                    "%c[Youtube Link Cleaner] %cCleaned URL: %c" + cleanUrl,
                    "color: pink",
                    "color: green; font-weight: bold;",
                    "color: white;"
                );
            })
            .catch((err) => {
                console.error("Failed to copy URL:", err);
            })
            .finally(() => {
                window.isProcessing = false;
            });
    });
}