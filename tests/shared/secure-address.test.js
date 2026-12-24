// Entering by http://playpivot.app moves to https:// keeping the page; on this computer (localhost) nothing moves.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { ROOT } = require("../helpers/paths"), { same } = require("../helpers/checks");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), code = fs.readFileSync(path.join(ROOT, "shared/core/security-guard.js"), "utf8");
  await p.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: `<script>${code}</script><p>PlayPivot</p>` }));
  for (const [from, to] of [["http://playpivot.app/modules/help/help.html?a=1#b", "https://playpivot.app/modules/help/help.html?a=1#b"], ["http://localhost/x.html", "http://localhost/x.html"], ["https://playpivot.app/", "https://playpivot.app/"]]) {
    await p.goto(from).catch(() => {}); await p.waitForTimeout(300); same(p.url(), to, from);
  }
  await b.close(); process.exit(same.failed && same.failed() ? 1 : 0);
})();
