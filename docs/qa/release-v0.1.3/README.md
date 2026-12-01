# v0.1.3 公開確認

## GitHub リリース

| 項目 | 確認結果 |
| --- | --- |
| 統合 | PR #1 をマージ。GitHub 上に必須チェックとレビュー要求はなく、マージ後のツリーは手動 QA 済みの PR と一致。 |
| ソースコミット | `7bec8ecd36e063345b6176f7628322f6bc9e826e` |
| 注釈付きタグ | `v0.1.3`、オブジェクト `af04c6381860e47a5cd50f1cc964436ceee9c39f`。SSH 署名をローカルと GitHub で検証済み。 |
| GitHub のソース tar.gz | ダウンロード後に展開し、タグから作成したローカルアーカイブの全ファイルと一致。取得時の SHA-256 は `7223bb7490f8a6b77488ea80e3010cb1a563a10c769d0d83defec2ce7c314bf7`。 |
| GitHub のソース ZIP | 同様に展開後の全ファイルが一致。取得時の SHA-256 は `1de990e9e8f6928b709db30860920f7aef3d4d1e8c38c4d609da999b304de0fd`。 |
| Orca の配布コンテンツハッシュ | `e11722d04dc5e2618b64bdb9ef151ea45709cfb4bd48d658bc2b1d5a87b57fb6`。展開したソースを `orca plugin inspect` で計算。 |
| パッケージ | `orca plugin validate` で配布マニフェスト 0.1.3 を確認。JavaScript は構文確認済み。Node の組み込み機能とシステムの sqlite3 を使用し、依存関係のインストールやビルド工程はない。 |

- [GitHub リリース](https://github.com/yoshhiide/orca-plugin-codex-session-inspector/releases/tag/v0.1.3)
- [PR #1](https://github.com/yoshhiide/orca-plugin-codex-session-inspector/pull/1)

## 画面確認

- 公開 Web 掲載は実ページを表示するために Orca の内蔵 Browser を使用。タグ公開前に掲載バージョン 0.1.2、権限表示、ギャラリー 3 枚を確認した。
- 正規 URL を同じ Browser で再読み込みし、15:17 JST には v0.1.2 と旧コミット `e4bbd0b`、15:18 JST には v0.1.3 と公開コミット `7bec8ec` を確認した。更新後も Community 表示、フルアクセス、カバー、ギャラリー 3 枚が表示された。GitHub 公開から約 57 分で新しい表示を確認した。
- macOS の Orca 1.4.284 では、配布先の画面を確認するため Orca Computer Use を使用。プラグイン設定で検索し、Community の yoshhiide 版と開発用の local 版が別の項目に表示されることを確認した。
- ネイティブの「カタログを更新」後、Community の詳細画面に v0.1.3、配布元、フルアクセスと要求権限、カバー画像が表示された。
- オーナーが導入した Community 配布版を読み戻し、v0.1.3、配布コミット、コンテンツハッシュ、再承認不要の状態を確認した。Orca Computer Use で `yoshhiide` 版のサイドバーを開くと「Codex セッション」と検索欄が表示され、ワーカーは `running` になった。一致しない検索語で絞り込んでから `orca plugin shot` でパネルだけを撮影し、撮影後に検索語を消した。
- タイムライン操作は [変更時の手動 QA](../timeline-refresh/README.md) を参照。確認データと、大容量履歴や複数パネルに関する制約も同記録に記載した。

[更新前の公開 Web 掲載](community-web-before.png)

[更新後の公開 Web 掲載](community-web-after.png)

[ネイティブの v0.1.3 詳細と権限確認](community-native-approval.png)

[ネイティブで起動した Community 配布版のパネル](community-native-running.png)

## Community 配布元

Community ミラーの `refs/tags/yoshhiide/orca-plugin-codex-session-inspector/0.1.3` を取得し、配布コミットと全ファイルが GitHub リリースに一致することを確認した。ミラーのコミットから `orca plugin release-entry` で算出したコンテンツハッシュも、展開済みアーカイブのハッシュに一致した。

2026-12-01 14:32 JST の [Community カタログ更新](https://github.com/stablyai/orca-community-plugins/commit/91660dbf3ef7074e6d8ef29a9b913595f5a65302) で、最新リリースが v0.1.3、配布参照先が `https://github.com/yoshhiide/orca-plugin-codex-session-inspector.git` の `v0.1.3`、状態が `listed` であることを確認した。ロックファイルのコミットとコンテンツハッシュが配布物に一致した。

14:55 JST の [次回カタログ更新](https://github.com/stablyai/orca-community-plugins/commit/32e23f1b47259edc39a53268861539851aa187ee) で配布参照先が Community ミラーへ切り替わった。バージョン、コミット、コンテンツハッシュは初回掲載と一致した。オーナーが導入した配布版の取得元は初回掲載時の GitHub リポジトリだった。
