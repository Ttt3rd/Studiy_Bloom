# Study Bloom

HTML/CSS/JavaScriptだけで動作する、GitHub Pages向けの学習時間・日割り計画管理アプリです。

## 公開方法（GitHub Pages）
1. GitHubでリポジトリを作成します。
2. `index.html` をリポジトリのルートにアップロードします。
3. Settings → Pages → Build and deployment で `Deploy from a branch` を選択します。
4. Branch を `main`、Folder を `/ (root)` にして Save。
5. 公開されたHTTPS URLを開いて利用します。

## Dropbox連携の初期設定
1. [Dropbox App Console](https://www.dropbox.com/developers/apps) でアプリを作成します。
2. APIは `Scoped access`、アクセス範囲は `App folder` を選択します。
3. Permissionsで `files.content.read` と `files.content.write` を有効にして保存します。
4. OAuth 2のRedirect URIsに、公開したGitHub PagesのURLを完全一致で登録します（例：`https://ユーザー名.github.io/リポジトリ名/`）。
5. アプリのApp KeyをStudy Bloomの「バックアップ」→「Dropbox連携」に入力して接続します。

Dropboxへの保存先はアプリ専用フォルダ内の `study-bloom-backup.json` です。App Secretは使いません。ブラウザ側OAuth PKCEを利用し、アクセストークンはブラウザのセッションストレージに保持します。セッション終了後は再接続が必要です。

## AI課題表の一括登録
1. 課題表の写真やPDFをAIに読み込ませます。
2. 「計画をつくる」→「AIで課題表を読み取り、一括登録」で「AI用プロンプトをコピー」します。
3. 課題表とプロンプトをAIに渡し、JSON形式の回答を取得します。
4. JSONを入力欄に貼り、「内容をチェック」を押します。
5. 検証結果を確認し、「一括登録」を押します。

AIの読み取り誤りや日付・範囲の誤認がないか、必ず元の課題表と照合してください。「チェックコードをコピー」から、JSONの形式検証用JavaScriptも取得できます。

## データについて
- 学習データはブラウザのLocalStorageに保存されます。
- Dropboxバックアップは利用者が操作したときに保存・復元されます。自動同期ではありません。
- 端末移行時はDropbox連携、またはJSONエクスポート／インポートを利用してください。
- ブラウザのデータ削除でLocalStorageの内容が消える可能性があるため、定期的なバックアップを推奨します。
