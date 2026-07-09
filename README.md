# ふたりの買い物リスト

同棲している2人で同じ買い物リストを共有するための、シンプルなブラウザアプリです。iPhone、iPad、Mac のブラウザから使いやすいように、スマホ表示を優先して作っています。

## 主な機能

- 買うものの追加、編集、削除
- 商品名、数量、カテゴリ、優先度、期限日、メモの登録
- 購入済みチェックと未購入への戻し
- 購入済み商品の横線表示、薄いグレー表示
- 購入日時の保存
- Firestore への保存
- 起動時同期、同期ボタン、リアルタイム同期
- 期限切れ、今日まで、3日以内の強調表示
- カテゴリ絞り込み
- 購入済みの非表示
- 購入済みの一括削除
- 検索
- 期限順、優先度順ソート
- よく買うものから再追加
- 最終同期時刻の表示
- `?room=home` のようなルームID共有

## 使用技術

- Vite
- React
- JavaScript
- CSS
- Firebase Firestore
- lucide-react

## データ構造

Firestore は次の構成を使います。

```text
rooms/{roomId}/items/{itemId}
```

各商品データは次の形です。

```js
{
  id,
  roomId,
  name,
  quantity,
  category,
  priority,
  dueDate,
  memo,
  purchased,
  purchasedAt,
  createdAt,
  updatedAt
}
```

## Firebase設定方法

1. [Firebase Console](https://console.firebase.google.com/) でプロジェクトを作成します。
2. プロジェクト設定から Web アプリを追加します。
3. 表示された Firebase config の値を控えます。
4. Firestore Database を作成します。
5. まずはテスト用に読み書きできる状態で動作確認します。
6. 公開前に Firestore のセキュリティルールを必ず設定します。

## .env の作り方

`.env.example` をコピーして `.env` を作成します。

```bash
cp .env.example .env
```

`.env` に Firebase の値を設定します。

```env
VITE_FIREBASE_API_KEY=xxxxxxxx
VITE_FIREBASE_AUTH_DOMAIN=xxxxxxxx.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=xxxxxxxx
VITE_FIREBASE_STORAGE_BUCKET=xxxxxxxx.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=xxxxxxxx
VITE_FIREBASE_APP_ID=xxxxxxxx
```

`.env` は `.gitignore` に含めています。Firebase の API キーや設定値を GitHub に直接載せないでください。

`.env` を使わずに公開した場合は、初回表示時にアプリ内の Firebase 設定フォームが出ます。Firebase Console の Web アプリ設定値を入力すると、そのブラウザの localStorage に保存され、Firestore 同期を使えます。別の iPhone、iPad、Mac でも同じ Firebase 設定値と同じ `room` を使うと同じリストを共有できます。

本番運用では、Netlify/Vercel/Sites の環境変数に Firebase 設定値を登録する方法がおすすめです。

## ローカル起動方法

```bash
npm install
npm run dev
```

表示されたローカルURLをブラウザで開きます。

ルームを指定する場合は、URL に `?room=home` のように付けます。

```text
http://127.0.0.1:5173/?room=home
```

## GitHubに公開する手順

```bash
git init
git add .
git commit -m "Create shopping list app"
git branch -M main
git remote add origin https://github.com/YOUR_NAME/YOUR_REPOSITORY.git
git push -u origin main
```

公開前に `.env` が含まれていないことを確認してください。

```bash
git status
```

## Netlifyで公開する手順

1. Netlify で GitHub リポジトリを選択します。
2. Build command に `npm run build` を設定します。
3. Publish directory に `dist` を設定します。
4. Environment variables に `.env` と同じ Firebase 設定値を登録します。
5. Deploy します。

## Vercelで公開する手順

1. Vercel で GitHub リポジトリを Import します。
2. Framework Preset は Vite を選びます。
3. Build command は `npm run build` のままでOKです。
4. Output directory は `dist` にします。
5. Environment Variables に Firebase 設定値を登録します。
6. Deploy します。

## Firestoreのセキュリティルールについて

最初の動作確認ではテストモードでも動きますが、公開URLで使う前に必ずルールを見直してください。

このアプリは個人用の簡易アプリなので、まずは次のような改善を検討してください。

- Firebase Authentication の匿名認証を使う
- 2人だけが知っているルームIDを使う
- ルームごとに参加者UIDを保存して、そのUIDだけ読み書き可能にする
- 簡易パスコードを追加して、正しいパスコードのルームだけ表示する

例として、匿名認証を導入したあとに `rooms/{roomId}/members/{uid}` を作り、メンバーだけ許可する設計にすると安全性を上げやすいです。

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /rooms/{roomId}/items/{itemId} {
      allow read, write: if request.auth != null
        && exists(/databases/$(database)/documents/rooms/$(roomId)/members/$(request.auth.uid));
    }
  }
}
```

このサンプルルールを使う場合は、別途 Firebase Authentication と members ドキュメントの作成が必要です。

## 注意点

- `.env` は GitHub に公開しないでください。
- Firebase の設定値は Netlify/Vercel の環境変数にも登録してください。
- Firestore のセキュリティルールを本番公開前に設定してください。
- `?room=home` の room ID が同じ人同士で同じリストを共有します。
- room ID を知っている人がアクセスできる設計なので、公開URLを広く共有しないでください。

## 変更したいとき

- 画面や色を変える: `src/styles.css`
- 機能や表示内容を変える: `src/main.jsx`
- Firebase 設定の読み込みを変える: `src/firebase.js`
- アプリ名やHTMLの基本設定を変える: `index.html`
