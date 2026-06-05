const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }
  });
  const page = await context.newPage();
  
  console.log("Navigating to http://localhost:5173/...");
  await page.goto("http://localhost:5173/");
  await page.waitForTimeout(2000); // wait for React to mount and load
  
  const rootHtml = await page.innerHTML("#root");
  console.log("HTML length of #root:", rootHtml.length);
  console.log("--- ROOT HTML PREVIEW ---");
  console.log(rootHtml.slice(0, 1000));
  
  // Let us save a screenshot to artifacts
  const screenshotPath = "/home/trh_thanh30/.gemini/antigravity/brain/879149c3-d003-4ada-aff6-0d3b8c3d9c96/scratch_qa_screenshot.png";
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log("Screenshot saved to:", screenshotPath);
  
  await browser.close();
})();
