# OpenAI Realtime API 文字起こしWebアプリ実装プラン

## アーキテクチャ概要
- **フロントエンド**: Vanilla JavaScript SPA
- **API接続**: WebRTCでOpenAI Realtime APIに接続
- **音声入力**: WebRTC getUserMedia APIを使用
- **認証**: Standard API Key (個人使用、localStorage保存)
- **データ保存**: localStorage (APIキーとUIの状態管理)

## 接続方式: WebRTC
- **利点**: ブラウザ環境に最適化、音声処理が組み込み済み、ネットワーク状態に堅牢
- **認証**: Standard API Key (ユーザー個人管理)
- **実装**: RTCPeerConnection + データチャネル

## ファイル構造
```
/
├── index.html              # メインHTML
├── styles.css             # スタイリング
├── script.js              # メインアプリケーションロジック
├── config.js              # 設定とAPIキー管理
├── webrtc-handler.js      # WebRTC接続とイベント管理
└── websocket-handler.js   # WebSocket接続（代替実装）
```

## 主要コンポーネント設計

### 1. 設定管理 (ConfigManager)
- Standard API Key入力/保存
- localStorage管理
- APIキー検証と表示制御

### 2. WebRTC接続管理 (WebRTCHandler)
- RTCPeerConnection設定
- 音声ストリーム管理
- データチャネルでのイベント通信
- SDP交換処理

### 3. 音声キャプチャ (AudioCapture)
- getUserMedia API使用
- 音声ストリームの取得
- 音声レベル表示

### 4. リアルタイム通信 (RealtimeManager)
- OpenAI Realtime APIとの通信
- 文字起こしイベント処理
- エラーハンドリング

### 5. UI表示 (TranscriptionDisplay)
- リアルタイム文字起こし表示
- 接続状態インジケーター
- 録音制御

## 実装手順
1. **APIキー設定画面の実装**
2. **WebRTC接続とSDP交換の実装**
3. **音声キャプチャとストリーミング**
4. **文字起こしイベントの処理**
5. **UI/UX実装とエラーハンドリング**
6. **WebSocket代替実装（オプション）**

## 技術仕様
- **音声形式**: PCM, 24kHz sampling rate (WebRTCが自動処理)
- **API**: OpenAI Realtime API
- **最新モデル**: `gpt-4o-realtime-preview-2025-06-03`
- **認証**: Standard API Key (localStorage保存)
- **ブラウザ要件**: WebRTC対応ブラウザ

## WebRTC実装詳細

### 1. APIキー取得
```javascript
// localStorageからStandard API Keyを取得
const API_KEY = localStorage.getItem('openai_api_key');
if (!API_KEY) {
  throw new Error('API key not found. Please configure your OpenAI API key.');
}
```

### 2. WebRTC接続初期化
```javascript
// RTCPeerConnection作成
const pc = new RTCPeerConnection();

// 音声出力設定
const audioEl = document.createElement("audio");
audioEl.autoplay = true;
pc.ontrack = e => audioEl.srcObject = e.streams[0];

// マイク入力追加
const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
pc.addTrack(ms.getTracks()[0]);

// データチャネル設定
const dc = pc.createDataChannel("oai-events");
dc.addEventListener("message", (e) => {
  // Realtime APIイベント処理
  handleRealtimeEvent(JSON.parse(e.data));
});
```

### 3. SDP交換とAPI接続
```javascript
const offer = await pc.createOffer();
await pc.setLocalDescription(offer);

const baseUrl = "https://api.openai.com/v1/realtime";
const model = "gpt-4o-realtime-preview-2025-06-03";
const sdpResponse = await fetch(`${baseUrl}?model=${model}`, {
  method: "POST",
  body: offer.sdp,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    "Content-Type": "application/sdp"
  },
});

const answer = { type: "answer", sdp: await sdpResponse.text() };
await pc.setRemoteDescription(answer);
```

### 4. APIキー設定画面
```javascript
// APIキー設定と保存
function saveApiKey() {
  const apiKey = document.getElementById('api-key-input').value.trim();
  if (!apiKey) {
    alert('Please enter a valid API key');
    return;
  }
  
  // 簡易的な形式チェック
  if (!apiKey.startsWith('sk-')) {
    alert('OpenAI API key should start with "sk-"');
    return;
  }
  
  localStorage.setItem('openai_api_key', apiKey);
  alert('API key saved successfully!');
  updateUI();
}

// 保存されたAPIキーの確認
function checkApiKey() {
  const apiKey = localStorage.getItem('openai_api_key');
  return apiKey ? apiKey.substring(0, 7) + '...' : null;
}
```

## セキュリティ考慮事項

### ⚠️ Standard API Key使用時のリスク
- **API キーの露出**: localStorageは開発者ツールで閲覧可能
- **XSS攻撃**: 悪意のあるスクリプトによるキー盗取リスク
- **ネットワーク傍受**: ブラウザ拡張機能による通信内容確認
- **共有PC使用時**: 他ユーザーによるlocalStorageアクセス
- **料金請求リスク**: キー盗取時の意図しない課金

### 🛡️ リスク軽減策
- **個人使用限定**: 各ユーザーが自分のキーを管理
- **HTTPS必須**: 暗号化通信でネットワーク傍受を防止
- **使用量制限**: OpenAI側での利用制限設定を推奨
- **定期的なキー更新**: セキュリティのため定期的にAPI key更新
- **セキュア環境での利用**: 信頼できるデバイス・ネットワークでの使用

## 参考リソース
- [OpenAI Realtime Console Demo](https://github.com/openai/openai-realtime-console)
- [WebRTC Solar System Demo](https://github.com/openai/openai-realtime-solar-system)
- [WebRTC API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API)