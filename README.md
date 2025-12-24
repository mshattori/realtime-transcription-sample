# OpenAI Realtime Transcription Webアプリ

OpenAI Realtime APIのtranscription専用モードを使用したリアルタイム音声文字起こしWebアプリケーションです。

## 特徴

- **transcription専用モード**: Speech-to-Speechではなく、純粋な文字起こし
- **リアルタイム文字起こし**: 音声入力を即座にテキスト化
- **増分表示**: delta/partialイベントでリアルタイム更新
- **WebRTC接続**: OpenAI Realtime APIとの直接接続
- **音声レベル表示**: 録音状態の視覚的フィードバック
- **APIキー管理**: localStorageでの安全な保存
- **レスポンシブUI**: デスクトップ・モバイル対応

## セットアップ

### 必要な準備

- OpenAI API Key (sk-で始まるキー)
- モダンブラウザ (Chrome, Firefox, Safari, Edge)
- HTTPSサーバー環境

### 本番環境での使用

本アプリケーションはHTTPS環境でのみ動作します。以下のいずれかの方法でデプロイしてください：

- **GitHub Pages**: 静的サイトホスティング
- **Netlify/Vercel**: 自動HTTPS対応
- **AWS S3 + CloudFront**: CDN経由でHTTPS配信
- **自己ホスト**: SSL証明書を設定したWebサーバー

## 開発・テスト環境セットアップ

⚠️ **開発用**: ローカルでのテスト時のみ使用

### 1. ngrokのインストール

```bash
# macOS (Homebrew)
brew install ngrok

# Linux/Windows
# https://ngrok.com/download からダウンロード
```

### 2. ngrokの認証設定

```bash
# ngrokサイトでアカウント作成後、認証トークンを取得
ngrok config add-authtoken YOUR_AUTHTOKEN
```

### 3. 開発サーバーの起動

#### Step 1: HTTPサーバーを起動

```bash
# プロジェクトディレクトリで実行
python3 -m http.server 8080
```

#### Step 2: ngrokでHTTPS化

新しいターミナルウィンドウで：

```bash
ngrok http 8080
```

#### Step 3: アプリケーションにアクセス

ngrokが表示するHTTPS URLにアクセス：
```
https://xxxxx-xx-xx-xxx-xxx.ngrok-free.app
```

## 使用方法

### 1. APIキーの設定

1. OpenAI API Keyを入力フィールドに貼り付け
2. 「保存」ボタンをクリック
3. 設定完了を確認

### 2. 接続と録音

1. 「接続」ボタンをクリックしてOpenAI Realtime APIに接続
2. マイクアクセス許可を承認
3. 「録音開始」ボタンをクリック
4. 音声レベルバーで入力状態を確認
5. リアルタイムで文字起こし結果を確認

### 3. 録音停止

- 「録音停止」ボタンをクリック
- または「切断」で全体を停止

## ファイル構成

```
/
├── index.html              # メインHTML
├── styles.css             # スタイリング
├── script.js              # メインアプリケーションロジック
├── config.js              # 設定とAPIキー管理
├── webrtc-handler.js      # WebRTC接続とイベント管理
└── README.md              # このファイル
```

## トラブルシューティング

### マイクアクセスが拒否される場合

1. ブラウザのアドレスバーでマイクアイコンをクリック
2. 「許可」に変更
3. ページをリロード

### 接続エラーが発生する場合

1. APIキーが正しく設定されているか確認
2. HTTPSでアクセスしているか確認 (ngrok URL使用)
3. OpenAI APIの利用制限を確認
4. ブラウザの開発者ツールでエラーログを確認

### 音声が認識されない場合

1. マイクが正常に動作しているか確認
2. 音声レベルバーが反応しているか確認
3. 周囲のノイズレベルを確認
4. マイクの音量設定を確認

## セキュリティ注意事項

⚠️ **重要**: このアプリはStandard API Keyを使用します

### リスク
- APIキーがlocalStorageに保存される
- ブラウザの開発者ツールで閲覧可能
- 共有PCでの使用は非推奨

### 推奨事項
- 個人のデバイスでのみ使用
- 定期的なAPIキーの更新
- OpenAI側での利用制限設定
- 信頼できるネットワークでの使用

## 技術仕様

- **音声形式**: PCM16, 24kHz sampling rate
- **API**: OpenAI Realtime API (transcription mode)
- **モデル**: `gpt-4o-transcribe` (delta streamingサポート)
- **セッションタイプ**: `realtime.transcription_session`
- **イベント**: `conversation.item.input_audio_transcription.delta/completed`
- **接続方式**: WebRTC over HTTPS
- **ブラウザ要件**: WebRTC対応ブラウザ

## 開発者向け情報

### ローカル開発・テスト

開発・テスト時は上記のngrok手順に従ってHTTPS環境を構築してください。

```bash
# HTTPサーバー起動
python3 -m http.server 8080

# 別ターミナルでngrok起動
ngrok http 8080
```

### デバッグ

- ブラウザの開発者ツールでWebRTCイベントを確認
- コンソールログでRealtime APIイベントを監視
- ネットワークタブでSDP交換を確認

## 参考リソース

- [OpenAI Realtime API Documentation](https://platform.openai.com/docs/guides/realtime)
- [WebRTC API Documentation](https://developer.mozilla.org/docs/Web/API/WebRTC_API)
- [ngrok Documentation](https://ngrok.com/docs)