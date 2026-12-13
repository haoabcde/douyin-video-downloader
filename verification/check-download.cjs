const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const first = '1111111111111111111';
const second = '2222222222222222222';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const extension = path.resolve(process.argv[2] || path.join(__dirname, '..', 'extension'));
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'douyin-download-check-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, acceptDownloads: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1200, height: 800 },
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await worker.evaluate(() => {
      const download = chrome.downloads.download.bind(chrome.downloads);
      self.verificationDownloads = [];
      self.verificationRejectNext = false;
      chrome.downloads.download = (options, callback) => {
        self.verificationDownloads.push(options);
        if (self.verificationRejectNext) {
          self.verificationRejectNext = false;
          throw new Error('Test-only Chrome download failure');
        }
        return download({ ...options, url: 'data:video/mp4;base64,AAAAFGZ0eXBpc29tAAACAGlzb20=' }, callback);
      };
    });
    const downloads = () => worker.evaluate(() => self.verificationDownloads);
    const plans = new WeakMap();
    await context.route('https://www.douyin.com/**', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.isNavigationRequest()) {
        const dataVid = url.searchParams.get('no-id') ? '' : `data-e2e-vid="${first}"`;
        return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
          <style>body{margin:0;background:#19283a;color:#fff} video{width:100vw;height:100vh} .controls{position:fixed;top:24px;right:32px}</style>
          <main id="root"><section ${dataVid}><video></video></section><button class="controls">页面原有按钮</button></main>` });
      }
      const page = request.frame().page();
      const plan = plans.get(page);
      if (url.pathname === '/aweme/v1/web/aweme/favorite/') {
        return route.fulfill({ json: { status_code: 0, aweme_list: plan.favorites } });
      }
      if (url.pathname !== '/aweme/v1/web/aweme/detail/') return route.fulfill({ status: 404 });
      const vid = url.searchParams.get('aweme_id');
      if (!plan) return route.fulfill({ json: { status_code: 1 } });
      plan.requests.push(vid);
      if (plan.siteOnly && !url.searchParams.has('site')) return route.fulfill({ json: { status_code: 1 } });
      if (plan.wait) await delay(plan.wait);
      if (plan.refusal) return route.fulfill({ status: plan.refusal, json: {} });
      if (plan.failures > 0) {
        plan.failures--;
        return route.fulfill({ status: 503, json: {} });
      }
      if (plan.wrongId) return route.fulfill({ json: { status_code: 0, aweme_detail: { aweme_id: second, video: { bit_rate: [{}] } } } });
      return route.fulfill({ json: { status_code: 0, aweme_detail: {
        aweme_id: vid, author: { nickname: '测试作者' }, desc: `视频${vid} #测试`, text_extra: [{ hashtag_name: '测试' }],
        video: { format: 'mp4', bit_rate: [720, 1080].map(height => ({
          gear_name: `video_${height}`, bit_rate: height, play_addr: {
            width: height / 9 * 16, height, url_list: [`https://www.douyin.com/media/${vid}-${height}.mp4`],
          },
        })) },
      } } });
    });

    async function open(plan = {}, noId = false) {
      const page = await context.newPage();
      plan.requests = [];
      plans.set(page, plan);
      await page.goto(`https://www.douyin.com/jingxuan${noId ? '?no-id=1' : ''}`);
      await page.getByRole('button', { name: '下载当前视频' }).waitFor();
      return page;
    }

    const button = page => page.getByRole('button', { name: '下载当前视频' });
    const notice = (page, text) => page.getByText(text, { exact: true }).waitFor();
    const setVideoId = page => page.locator('section').evaluate((element, id) => { element.dataset.e2eVid = id; }, first);

    // Collection modals can render the video without calling the detail API.
    const collection = { refusal: 403, favorites: [{
      aweme_id: second, desc: '第二条', video: {
        play_addr: { width: 720, height: 1280, url_list: ['https://v.douyinvod.com/second.mp4'] },
      },
    }] };
    const modal = await open(collection);
    const hydrate = (page, id, encoded) => page.evaluate(({id, encoded}) => {
      const script = document.createElement('script');
      script.id = 'RENDER_DATA';
      script.type = 'application/json';
      const raw = JSON.stringify({ app: { videoDetail: {
        awemeId: id, authorInfo: { nickname: '首屏作者' }, desc: '首屏视频 #标签',
        textExtra: [{ hashtagName: '标签' }],
        video: { bitRateList: [720, 1080, 2160].map(height => ({
          width: height * 16 / 9, height, gearName: 'normal_' + height + '_0',
          videoFormat: 'mp4', bitRate: height * 1000,
          playAddr: [{ src: height === 2160 ? 'https://example.org/bad.mp4'
            : 'https://v.douyinvod.com/' + id + '-' + height + '.mp4' }],
        })) },
      } } });
      script.textContent = encoded ? encodeURIComponent(raw) : raw;
      document.head.append(script);
    }, { id, encoded });
    await hydrate(modal, first, true);
    await button(modal).click();
    await modal.locator('.is-done, .is-error').first().waitFor({ timeout: 5000 });
    assert.deepEqual(collection.requests, [], '有同一视频的首屏数据时不应额外请求详情');
    await notice(modal, '视频下载完成');
    assert.equal((await downloads()).at(-1).url, 'https://v.douyinvod.com/' + first + '-1080.mp4');
    assert.equal((await downloads()).at(-1).filename, 'douyin_downloader/@首屏作者 首屏视频 1080P.mp4');

    await modal.evaluate(async id => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', '/aweme/v1/web/aweme/favorite/');
      xhr.responseType = 'json';
      await new Promise((resolve, reject) => {
        xhr.onload = resolve;
        xhr.onerror = reject;
        xhr.send();
      });
      document.querySelector('section').dataset.e2eVid = id;
    }, second);
    await button(modal).click();
    await modal.waitForFunction(() => document.querySelectorAll('.is-done').length === 2);
    assert.equal((await downloads()).at(-1).url, 'https://v.douyinvod.com/second.mp4');
    assert.deepEqual(collection.requests, []);

    const stalePlan = { refusal: 403 };
    const stale = await open(stalePlan);
    await hydrate(stale, second, false);
    await button(stale).click();
    await notice(stale, '抖音未提供这条视频的下载信息，请刷新页面并播放后再试。');
    assert.deepEqual(stalePlan.requests, [first]);
    assert.equal((await downloads()).length, 2);
    await worker.evaluate(() => { self.verificationDownloads = []; });
    console.log('通过：收藏弹窗直接使用首屏画质，换视频复用收藏列表，不下载其他视频或站外地址。');

    const plan = { wait: 700 };
    const page = await open(plan);
    await button(page).click();
    await notice(page, '正在解析视频…');
    if (process.env.VERIFICATION_SCREENSHOT) await page.screenshot({ path: process.env.VERIFICATION_SCREENSHOT });
    await button(page).click();
    await page.locator('section').evaluate((element, id) => { element.dataset.e2eVid = id; }, second);
    const other = await context.newPage();
    await other.goto('about:blank');
    await other.bringToFront();
    await notice(page, '视频下载完成');
    const firstFiles = await downloads();
    assert.equal(firstFiles.length, 1);
    assert.equal(firstFiles[0].url, `https://www.douyin.com/media/${first}-1080.mp4`);
    assert.equal(firstFiles[0].filename, `douyin_downloader/@测试作者 视频${first} 1080P.mp4`);
    assert.equal(await other.locator('.douyin-video-downloader-snackbar').count(), 0);
    await button(page).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.douyin-video-downloader-snackbar')].filter(item => item.textContent === '视频下载完成').length === 2);
    assert.equal((await downloads())[1].url, `https://www.douyin.com/media/${second}-1080.mp4`);
    console.log('通过：点击立即反馈，连续点击去重，切视频不串单，完成提示回到原标签页，原画质与命名规则保持。');

    const retryPlan = { failures: 1 };
    const retry = await open(retryPlan, true);
    await setVideoId(retry);
    await button(retry).click();
    await notice(retry, '视频下载完成');
    assert.equal(retryPlan.requests.length, 2);

    const downPlan = { failures: 10 };
    const down = await open(downPlan, true);
    await setVideoId(down);
    await button(down).click();
    await notice(down, '网络请求失败，请检查连接后重试。');
    assert.equal(downPlan.requests.length, 2);
    downPlan.failures = 0;
    await button(down).click();
    await notice(down, '视频下载完成');
    assert.equal(downPlan.requests.length, 3);
    console.log('通过：请求失败自动重试一次，仍失败会提示，恢复网络后可再次点击。');

    const missing = await open({}, true);
    await button(missing).click();
    await notice(missing, '未识别到当前视频，等视频加载后再试。');
    for (const [refusal, text] of [
      [401, '请先在抖音网页登录，再打开这条视频。'],
      [403, '抖音未提供这条视频的下载信息，请刷新页面并播放后再试。'],
      [429, '请求过于频繁，请稍后再试。'],
    ]) {
      const blockedPlan = { refusal };
      const blocked = await open(blockedPlan);
      await button(blocked).click();
      await notice(blocked, text);
      assert.deepEqual(blockedPlan.requests, [first]);
    }
    const mismatch = await open({ wrongId: true });
    await button(mismatch).click();
    await notice(mismatch, '视频信息不完整，暂时无法下载。');
    console.log('通过：缺少视频 ID、拒绝访问、返回错误视频时均有明确提示。');

    const fallback = await open({ siteOnly: true });
    await fallback.evaluate(async id => {
      const response = await fetch(`/aweme/v1/web/aweme/detail/?aweme_id=${id}&site=1`);
      await response.json();
    }, first);
    await button(fallback).click();
    await notice(fallback, '视频下载完成');
    assert.equal((await downloads()).at(-1).url, `https://www.douyin.com/media/${first}-1080.mp4`);
    console.log('通过：常规解析缺数据时复用页面已收到的同一视频信息，仍选择原画质。');

    const rejected = await open();
    await worker.evaluate(() => { self.verificationRejectNext = true; });
    await button(rejected).click();
    await notice(rejected, 'Chrome 未能启动下载，请查看下载记录后再试。');
    await button(rejected).click();
    await notice(rejected, '视频下载完成');
    console.log('通过：Chrome 下载 API 拒绝后有提示，按钮可再次使用，真实浏览器下载完成事件可见。');
  } finally {
    await context.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
