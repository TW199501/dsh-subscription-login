# 分支規範：本 repo 為【第 3 種：自有專案】

> 完整規範：[分支規範：三種 repo 類型](https://linear.app/elf-express/document/分支規範三種-repo-類型貢獻型-fork私有-fork自有專案-128bf6e5e1f9)（Linear）
> 本檔只記錄這個 repo 的設定。人與 AI 動手前請先讀完本檔。

## 本 repo 資訊

| 項目                  | 值                                                |
| --------------------- | ------------------------------------------------- |
| 類型                  | 第 3 種：自有專案（沒有上游）                     |
| 本 repo（`origin`） | `TW199501/dsh-subscription-login`                 |
| 部署位置              | 無部署環境；使用者以 DSH 外掛安裝（開發機以本機目錄 link 安裝） |
| 版本與 tag            | 套件版本見 `package.json`（目前 `1.0.0`）；tag 為 `v<package.json version>`，目前尚未建立 tag |
| 自動檢查              | 目前沒有 GitHub Actions workflow；發版前須先補 CI，或由 Eddie 明確同意例外（elf-team-rule 規則 28） |

行尾：LF，由 `.gitattributes` 規定（範本：elf-team-rule `assets/gitattributes`）

## 分支用途

| 分支                      | 用途                 | 可否提交                 | 從哪裡更新      |
| ------------------------- | -------------------- | ------------------------ | --------------- |
| `main`                  | 主庫，只用來同步     | **不提交，只快轉** | `release`     |
| `dev`                   | 整合測試             | 只能經由開發分支合併     | —              |
| `feat/`、`fix/`、`docs/`、`chore/`、`test/` | 開發                 | 可以                     | 從 `dev` 開出 |
| `release`               | 唯一的穩定版，發佈用 | **不提交，只快轉** | 測過的 `dev`（緊急修正時 `hotfix/`） |
| `hotfix/`               | 緊急修正正式版       | 可以                     | 從 `origin/release` 開出 |

開發分支命名 `<類型>/e-<編號>-<英文短名>`（類型：`feat`、`fix`、`docs`、`chore`、`test`、`hotfix`；有 Spec／Plan 用 Plan 編號，單一工作單用該單編號）。本 repo 沒有 Linear 工作單時，省略 `<編號>`，例如 `docs/branching-doc`。

## 常用指令

開發：

```sh
git fetch origin
git switch -c feat/e-<編號>-<短名> origin/dev
```

送 PR（合併到 `dev` 一律使用 Create a merge commit，不可 squash 或 rebase）：

```sh
node build.mjs && node test/host.test.mjs
git add -A && git commit -m "feat: <說明>"
git push -u origin feat/e-<編號>-<短名>
gh pr create --repo TW199501/dsh-subscription-login --base dev --head feat/e-<編號>-<短名> --title "feat: <說明>" --body "<摘要>"
```

發佈（`dev` 測試通過後）：

```sh
git fetch origin
git log --oneline origin/release..origin/dev   # 先列出會帶進去的提交，給使用者確認
git switch release
git merge --ff-only origin/release   # 先把本機 release 更新到最新
git merge --ff-only origin/dev
git push origin release
```

更新主庫：

```sh
git fetch origin
git log --oneline origin/main..origin/release   # 先列出會帶進去的提交
git switch main
git merge --ff-only origin/release
git push origin main
```

緊急修正（hotfix，`dev` 有未測完的內容時）：

```sh
git fetch origin
git switch -c hotfix/e-<編號>-<短名> origin/release
# 修改、建置、測試、提交
git push -u origin hotfix/e-<編號>-<短名>
git log --oneline origin/release..origin/hotfix/e-<編號>-<短名>   # 先列出會帶進去的提交，給使用者確認
git fetch origin
git switch release
git merge --ff-only origin/release
git merge --ff-only origin/hotfix/e-<編號>-<短名>
git push origin release
git switch dev
git merge --ff-only origin/dev
git merge --no-edit origin/release
git push origin dev
git switch main
git merge --ff-only origin/main
git merge --ff-only origin/release
git push origin main
```

## 分支保護設定建議

建議在 GitHub 設定分支保護規則（Branch Protection Rules 或 Ruleset）：

* **`main` 與 `release`**：禁止 force push、禁止刪除、只允許維護者 push。**不要**設「必須經過 Pull Request」：這兩條分支是在本機 `merge --ff-only` 後直接 push 的，GitHub 的 PR 合併會產生新提交或新 SHA，無法快轉。
* **`dev`**：禁止 force push、禁止刪除；開發分支（`feat/*`、`fix/*`、`docs/*`、`chore/*`、`test/*`、`merge/*`）一律經 PR 合併，用 merge commit（elf-team-rule 規則 37），維護者保留直接 push 權限，給 hotfix 發佈後的 `release` → `dev` 合回使用。

## 禁止事項

* 不在 `main`、`release` 上提交，也不 force push。緊急修正一律走 hotfix，不直接改 `release`／`main`。
* 不在 check runs 未全部通過、或沒有 CI 且使用者未明確同意例外時快轉 `release`。
* 不把 `main` 當穩定版或發佈來源；正式對外版本以 tag 為準。
* 不直接在 `dev` 上開發。
* `--ff-only` 失敗或合併有衝突時，停下來回報，不要自行處理。
