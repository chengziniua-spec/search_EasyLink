const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const SITE1_BASE = 'http://120.79.98.64:8888';
// 该 secretkey 是网页公开查询页自带的固定密钥（前端代码里明文可见），不是用户账号凭证；
// 若以后失效，可通过环境变量 SITE1_SECRET 覆盖，不用改代码
const SITE1_SECRET = process.env.SITE1_SECRET || 'tEr2jfkss9hwtQhmkUu/nQ==';

const SITE2_BASE = 'http://203.195.161.123:8180';
const SITE2_FIELD_LIST = 'border.systemnumber,border.customernumber1,border.waybillnumber,border.tracknumber,border.newtracknumber,border.fbanumber';

async function querySite1(trackNumber) {
  const response = await axios.get(`${SITE1_BASE}/prod-api/order/track/html/getTrackByTrackNoNumberList`, {
    params: { waybillStr: trackNumber, secretkey: SITE1_SECRET },
    timeout: 8000
  });
  // 查不到单号时该接口返回的不是空数组，而是一条 code!=200、字段全为 null 的占位记录，需要过滤掉
  const data = (response.data.data || []).filter(item => item.code === 200);
  return { ...response.data, data };
}

// /trackItem 返回的是服务端渲染的 HTML 片段（时间轴 + 阶段进度条），不是 JSON，需要自己解析
function parseSite2DetailHtml(html) {
  const history = [];
  const timelineRe = /<span class="trackdate"[^>]*>([^<]*)<\/span>\s*<span class="trackinfo">([\s\S]*?)<\/span>/g;
  let m;
  while ((m = timelineRe.exec(html)) !== null) {
    history.push({
      date: m[1].trim(),
      info: m[2].replace(/\s+/g, ' ').trim()
    });
  }

  const steps = [];
  const stepRe = /stepData\.title\s*=\s*'([^']*)'\s*;\s*stepData\.stepCode\s*=\s*'([^']*)'\s*;\s*stepData\.time\s*=\s*'([^']*)'\s*;\s*stepData\.timeName\s*=\s*'([^']*)'\s*;/g;
  while ((m = stepRe.exec(html)) !== null) {
    steps.push({ title: m[1], stepCode: m[2], time: m[3], timeName: m[4] });
  }

  return { history, steps };
}

async function querySite2Detail(pkid, waybillNumber) {
  const response = await axios.post(
    `${SITE2_BASE}/trackItem`,
    new URLSearchParams({
      orderpkid: pkid,
      waybillnumber: waybillNumber,
      searchLang: 'zh'
    }),
    { timeout: 8000 }
  );
  return parseSite2DetailHtml(response.data);
}

async function querySite2(trackNumber) {
  const response = await axios.post(
    `${SITE2_BASE}/trackList`,
    new URLSearchParams({
      'searchList.waybillnumber': trackNumber,
      'searchListField.waybillnumber': SITE2_FIELD_LIST
    }),
    { timeout: 8000 }
  );
  const items = response.data.data || [];

  // 逐条补上完整轨迹时间轴和阶段进度，单条查不到详情不影响其它条目
  const enriched = await Promise.all(items.map(async item => {
    try {
      const detail = await querySite2Detail(item.pkid, item.waybillnumber);
      return { ...item, ...detail };
    } catch (e) {
      return item;
    }
  }));

  return { ...response.data, data: enriched };
}

app.post('/api/track-all', async (req, res) => {
  const trackNumber = (req.body.trackNumber || '').trim();
  if (!trackNumber) {
    return res.status(400).json({ error: '请提供查询单号' });
  }

  const [r1, r2] = await Promise.allSettled([
    querySite1(trackNumber),
    querySite2(trackNumber)
  ]);

  const results = [];

  if (r1.status === 'fulfilled') {
    results.push({ source: '物流源1', status: 'success', data: r1.value.data || [] });
  } else {
    results.push({ source: '物流源1', status: 'error', error: r1.reason.message });
  }

  if (r2.status === 'fulfilled') {
    results.push({ source: '物流源2', status: 'success', data: r2.value.data || [] });
  } else {
    results.push({ source: '物流源2', status: 'error', error: r2.reason.message });
  }

  res.json(results);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`聚合查询服务运行在 http://localhost:${PORT}`);
});
