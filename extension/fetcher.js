(() => {
  const nativeFetch = window.fetch;
  const details = new Map();
  const videoIdPattern = /^\d{15,25}$/;
  const detailPath = "/aweme/v1/web/aweme/detail/";
  const listPath =
    /^\/aweme\/v1\/web\/(?:aweme\/(?:favorite|listcollection|post|recommend|related)|tab\/feed|feed|follow\/feed|general\/search\/single)\/?$/;
  const cacheAge = 15 * 60 * 1000;
  const timeout = 8000;

  function mediaUrls(address) {
    const list = Array.isArray(address)
      ? address
      : (address?.url_list ?? address?.urlList);
    if (!Array.isArray(list)) return [];
    return list
      .map((entry) => (typeof entry === "string" ? entry : entry?.src))
      .filter((value) => {
        if (typeof value !== "string") return false;
        try {
          const u = new URL(value);
          return (
            u.protocol === "https:" &&
            !u.username &&
            !u.password &&
            /(^|\.)(douyinvod\.com|douyin\.com)$/.test(u.hostname) &&
            !/\.(m3u8|mpd)$/i.test(u.pathname)
          );
        } catch {
          return false;
        }
      });
  }

  // The initial player uses camelCase and [{src}], whereas list and detail
  // responses use snake_case and {url_list}. Keep only fields needed to save.
  function normalize(item) {
    const id = item?.aweme_id ?? item?.awemeId;
    const video = item?.video;
    if (typeof id !== "string" || !videoIdPattern.test(id) || !video) return;
    const rates = [];
    function addRate(rate) {
      const address = rate?.play_addr ?? rate?.playAddr;
      const urls = mediaUrls(address);
      if (!urls.length) return;
      const format = rate.videoFormat || rate.format || video.format || "mp4";
      if (!/^mp4$/i.test(format)) return;
      const width = Number(address.width || rate.width || video.width) || 0;
      const height = Number(address.height || rate.height || video.height) || 0;
      rates.push({
        gear_name:
          rate.gear_name || rate.gearName || Math.min(width, height) || "",
        bit_rate: Number(rate.bit_rate ?? rate.bitRate) || 0,
        play_addr: {
          width,
          height,
          url_list: urls,
          data_size: Number(address.data_size ?? rate.dataSize) || 0,
        },
      });
    }
    const variants = video.bit_rate ?? video.bitRateList;
    if (Array.isArray(variants)) variants.forEach(addRate);
    if (!rates.length) addRate(video);
    if (!rates.length) return;
    const tags = item.text_extra ?? item.textExtra;
    return {
      aweme_id: id,
      author: {
        nickname: String(
          item.author?.nickname ?? item.authorInfo?.nickname ?? "",
        ),
      },
      desc: String(item.desc || id),
      text_extra: Array.isArray(tags)
        ? tags.map((t) => ({ hashtag_name: t?.hashtag_name ?? t?.hashtagName }))
        : [],
      video: { format: "mp4", bit_rate: rates },
    };
  }

  // A collection modal can start with an embedded video and never issue a
  // matching JSON request. Read only that exact video, lazily on click.
  function initialDetail(id) {
    const raw = document.getElementById("RENDER_DATA")?.textContent?.trim();
    if (!raw || !raw.includes(id)) return;
    try {
      const data = JSON.parse(
        raw.startsWith("{") ? raw : decodeURIComponent(raw),
      );
      const item = data?.app?.videoDetail;
      if ((item?.awemeId ?? item?.aweme_id) === id) return normalize(item);
    } catch {}
  }

  function responseUrl(value) {
    try {
      const url = new URL(value);
      if (
        url.origin === "https://www.douyin.com" &&
        (url.pathname === detailPath || listPath.test(url.pathname))
      )
        return url;
    } catch {}
  }

  function remember(url, data) {
    if (data?.status_code !== 0) return;
    function save(item) {
      const detail = normalize(item);
      if (!detail) return;
      details.delete(detail.aweme_id);
      details.set(detail.aweme_id, { detail, saved: Date.now() });
      if (details.size > 60) details.delete(details.keys().next().value);
    }
    if (url.pathname === detailPath) {
      if (data.aweme_detail?.aweme_id === url.searchParams.get("aweme_id"))
        save(data.aweme_detail);
      return;
    }
    if (Array.isArray(data.aweme_list)) data.aweme_list.forEach(save);
    if (Array.isArray(data.data))
      data.data.forEach((row) => save(row?.aweme_info));
  }

  // Observe only responses the current page already requested. Never prefetch
  // on scroll, replay a signed request or open another tab for parameters.
  window.fetch = function (...args) {
    const response = Reflect.apply(nativeFetch, this, args);
    response
      .then((result) => {
        const url = responseUrl(result.url);
        if (url && result.ok)
          return result
            .clone()
            .json()
            .then((data) => remember(url, data));
      })
      .catch(() => {});
    return response;
  };

  const xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener(
      "load",
      () => {
        const url = responseUrl(this.responseURL);
        if (!url || this.status !== 200) return;
        try {
          if (this.responseType === "json") remember(url, this.response);
          else if (!this.responseType || this.responseType === "text")
            remember(url, JSON.parse(this.responseText));
        } catch {}
      },
      { once: true },
    );
    return Reflect.apply(xhrSend, this, args);
  };

  async function fetchDetail(id) {
    const url = new URL(detailPath, "https://www.douyin.com");
    url.searchParams.set("aweme_id", id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await Reflect.apply(nativeFetch, window, [
        url,
        { method: "GET", signal: controller.signal },
      ]);
      if (response.status === 401) return { error: "login" };
      if (response.status === 403) return { error: "refused" };
      if (response.status === 429) return { error: "limited" };
      if (response.status >= 500) return { error: "network" };
      if (!response.ok) return { error: "unavailable" };
      const data = await response.json();
      if (data?.status_code !== 0 || !data.aweme_detail)
        return { error: "unavailable" };
      const detail = normalize(data.aweme_detail);
      return detail?.aweme_id === id ? { detail } : { error: "incomplete" };
    } catch (error) {
      return {
        error: controller.signal.aborted
          ? "timeout"
          : error.name === "SyntaxError"
            ? "unavailable"
            : "network",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function playerDetail(id, observedAfter) {
    const entry = details.get(id);
    if (
      entry &&
      entry.saved > observedAfter &&
      Date.now() - entry.saved < cacheAge
    )
      return entry.detail;
    if (!observedAfter) return initialDetail(id);
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (
      message?.type !== "DouyinGetDetail" ||
      typeof message.requestId !== "string"
    )
      return;
    const { videoId, requestId, observedAfter = 0 } = message;
    if (typeof videoId !== "string" || !videoIdPattern.test(videoId)) return;
    let detail = playerDetail(videoId, observedAfter);
    let result;
    if (!detail) {
      result = await fetchDetail(videoId);
      // The player may have finished loading while the request was in flight.
      if (!result.detail) detail = playerDetail(videoId, observedAfter);
    }
    window.postMessage(
      {
        type: "DouyinDetailResult",
        requestId,
        ...(detail ? { detail, source: "player" } : result),
      },
      location.origin,
    );
  });
})();
