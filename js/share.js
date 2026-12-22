/*
  Share the Power Rankings: a button on the page opens a ready-made image of the whole
  table, to send to a group chat or save, and a copy-link button. The image is drawn from
  the same snapshot as the page (shareLines, tested) onto a canvas; managers get a letter
  in a circle because a browser won't export a picture that holds another site's photos.
*/
const Share = (function () {
  const SIZE = { width: 1080, height: 1350 };

  // What the image says: { title, sub, last, rows: [{ rank, name, record, score, chance, out }] }.
  function shareLines(snapshot, alive) {
    const settled = snapshot.rows.every((r) => Number.isFinite(r.titlePct)) && oddsSettled(snapshot.rows);
    const rows = [...snapshot.rows]
      .sort((a, b) => a.powerRank - b.powerRank || a.prScore - b.prScore)
      .map((r) => ({
        rank: rankLabel(r.powerRank),
        name: managerName(r),
        record: r.record,
        score: Number.isFinite(r.prScore) ? r.prScore.toFixed(2) : "\u2014",
        chance: settled ? titleOddsText(r, alive) : `${num1(r.playoffPct)}%`,
      }));
    return { title: "Power Rankings", sub: `${snapshot.season} \u00b7 After Week ${snapshot.week}`, last: settled ? "Title odds" : "Playoffs", rows };
  }

  const rankLabel = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  function draw(canvas, lines) {
    const { width, height } = SIZE;
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(name).trim();
    const [display, body] = ["Oswald, sans-serif", "Inter, sans-serif"];
    const text = (s, x, y, font, fill, align = "left") => {
      g.font = font;
      g.fillStyle = fill;
      g.textAlign = align;
      g.fillText(s, x, y);
    };
    g.textBaseline = "middle";
    g.fillStyle = color("--bg");
    g.fillRect(0, 0, width, height);

    const pad = 64;
    text("FUNTASY TOOTBALL.", pad, 74, `600 32px ${display}`, color("--chalk-dim"));
    text(lines.title.toUpperCase(), pad, 146, `600 78px ${display}`, color("--chalk-header"));
    text(lines.sub, width - pad, 150, `500 30px ${body}`, color("--chalk"), "right");

    const [xRecord, xScore, xLast] = [650, 830, width - pad];
    const headY = 226;
    [["Record", xRecord], ["PR Score", xScore], [lines.last, xLast]].forEach(([s, x]) => text(s, x, headY, `500 24px ${body}`, color("--chalk-dim"), "right"));
    const top = headY + 28;
    const step = Math.min(88, (height - top - 48) / lines.rows.length);
    lines.rows.forEach((r, i) => {
      const y = top + step * (i + 0.5);
      if (i % 2 === 0) {
        g.fillStyle = color("--card");
        g.fillRect(pad - 24, top + step * i, width - 2 * pad + 48, step);
      }
      text(r.rank, pad + 34, y, `600 36px ${display}`, i === 0 ? color("--gold") : color("--chalk-dim"), "right");
      g.fillStyle = color("--line-strong");
      g.beginPath();
      g.arc(pad + 88, y, 24, 0, 2 * Math.PI);
      g.fill();
      text(r.name.charAt(0).toUpperCase(), pad + 88, y + 1, `600 24px ${body}`, color("--chalk"), "center");
      text(r.name, pad + 130, y, `600 32px ${body}`, color("--chalk-header"));
      text(r.record, xRecord, y, `500 30px ${body}`, color("--chalk"), "right");
      text(r.score, xScore, y, `600 36px ${display}`, color("--chalk-header"), "right");
      text(r.chance, xLast, y, `500 30px ${body}`, r.chance === "Out" ? color("--chalk-dim") : color("--gold"), "right");
    });
  }

  let current = null; // what the button on the page would share

  async function open() {
    if (!current) return;
    let box = document.getElementById("site-share");
    if (!box) {
      box = document.createElement("dialog");
      box.id = "site-share";
      box.className = "share";
      box.setAttribute("aria-label", "Share the Power Rankings");
      box.innerHTML = `
        <canvas role="img" aria-label="Image of the Power Rankings"></canvas>
        <div class="share-actions">
          <button type="button" class="share-main" data-share-image></button>
          <button type="button" data-share-link>Copy link</button>
          <button type="button" data-share-close>Close</button>
        </div>`;
      document.body.appendChild(box);
      box.addEventListener("click", (e) => {
        if (e.target === box || e.target.closest("[data-share-close]")) box.close();
        if (e.target.closest("[data-share-image]")) sendImage(box);
        if (e.target.closest("[data-share-link]")) copyLink(e.target);
      });
    }
    box.querySelector("[data-share-image]").textContent = canSendFiles() ? "Share image" : "Save image";
    box.querySelector("[data-share-link]").textContent = "Copy link";
    box.showModal();
    // The canvas can only use fonts the page has already loaded.
    await Promise.all(["600 40px Oswald", "500 30px Inter", "600 30px Inter"].map((f) => document.fonts.load(f))).catch(() => {});
    draw(box.querySelector("canvas"), current);
  }

  const blank = () => new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" });
  function canSendFiles() {
    return !!(navigator.canShare && window.matchMedia("(pointer: coarse)").matches && navigator.canShare({ files: [blank()] }));
  }

  function sendImage(box) {
    box.querySelector("canvas").toBlob(async (blob) => {
      const name = `power-rankings-${current.sub.replace(/\D+/g, "-")}.png`;
      if (canSendFiles()) {
        // Closing the phone's share sheet without sending rejects, which is not an error.
        await navigator.share({ files: [new File([blob], name, { type: "image/png" })] }).catch(() => {});
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, "image/png");
  }

  async function copyLink(button) {
    const url = location.href.split("#")[0];
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = "Copied";
    } catch (err) {
      window.prompt("Copy this link:", url);
    }
  }

  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-share-open]") && open());
  }

  return {
    shareLines,
    offer: (snapshot, alive) => (current = shareLines(snapshot, alive)),
  };
})();
