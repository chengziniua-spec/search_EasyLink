# 转运物流聚合查询系统

将两个转运物流查询网址合并成一个网址：输入一次快递单号，同时查询两个平台的轨迹信息，结果并排展示。

## 集成的物流网址

1. **物流源1**（Vue单页应用后台）
   - 公开查询接口: `GET http://120.79.98.64:8888/prod-api/order/track/html/getTrackByTrackNoNumberList?waybillStr=单号&secretkey=固定密钥`
   - 无需登录，`secretkey` 是该网站公开查询页前端代码里自带的固定密钥
2. **物流源2**（T6国际物流专线管理系统）
   - 公开查询接口: `POST http://203.195.161.123:8180/trackList`，表单字段 `searchList.waybillnumber=单号`
   - 对应的网页地址: http://203.195.161.123:8180/track（无需登录的"轨迹查询"页）

这两个接口都是通过分析各自网站"轨迹查询"页面实际发出的请求确定的，不是猜测的。

## 安装步骤

```bash
cd d:\chaxun
npm install
npm start
```

访问 `http://localhost:3000`。

## 使用方法

1. 在输入框中输入快递单号/物流单号
2. 点击"查询"按钮或按 Enter
3. 后端并发请求两个平台的接口，结果分别显示在两张卡片中
4. 每条记录展示客户参考号、运单号、转单号、目的地、最新轨迹、轨迹时间等关键信息，点击"查看原始数据"可看完整返回的 JSON

## 项目结构

```
d:\chaxun\
├── server.js           # Express 后端，聚合两个物流接口
├── package.json         # 项目依赖配置
├── public/
│   └── index.html       # 前端页面
└── README.md            # 项目说明文档
```

## API端点

### POST /api/track-all

**请求体:**
```json
{ "trackNumber": "快递单号" }
```

**响应:**
```json
[
  { "source": "物流源1", "status": "success", "data": [ /* 物流源1原始返回的 data 数组 */ ] },
  { "source": "物流源2", "status": "success", "data": [ /* 物流源2原始返回的 data 数组 */ ] }
]
```

某一方请求失败时，对应项为 `{ "source": "...", "status": "error", "error": "错误信息" }`。

## 配置说明

如果物流源1的 `secretkey` 失效或物流源2的接口路径变化，编辑 `server.js` 顶部的常量：

```javascript
const SITE1_SECRET = 'tEr2jfkss9hwtQhmkUu/nQ==';
const SITE2_FIELD_LIST = 'border.systemnumber,border.customernumber1,...';
```

如需新增第三个物流源，参考 `querySite1`/`querySite2` 的写法新增一个查询函数，并加入 `Promise.allSettled` 数组。

## 常见问题

### Q: 某个物流源一直查不到数据？
**A:** 先确认该单号确实是该平台在处理的单号——两个平台各自独立，一个单号通常只会在其中一个系统里有记录。

### Q: 提示跨域错误？
**A:** 前端只请求本机的 `/api/track-all`，两个物流网址的请求是后端 Node 发出的（服务器到服务器），不受浏览器跨域限制。

### Q: 物流源1的接口以后会不会失效？
**A:** `secretkey` 是网页前端硬编码的固定密钥，理论上会跟着网站改版失效，需要重新在浏览器开发者工具里抓一次新的请求参数。

## 技术栈

- **后端**: Node.js + Express.js + Axios
- **前端**: HTML5 + CSS3 + Vanilla JavaScript

## 许可证

MIT
