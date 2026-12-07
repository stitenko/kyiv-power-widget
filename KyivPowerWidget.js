// Variables used by Scriptable.
// These must be at the top of the file. Don't edit.
// icon-color: deep-blue; icon-glyph: bolt;

// Kyiv Power Widget
// Power outage schedule and actual electricity status for Kyiv.
// Supports Home Screen Small/Medium and Lock Screen 1-cell/2-cell widgets.
//
// Parameter: queue|telegram_channel|address[|bezsvitla_link]
// Example: 18.1|Svitlobot_Romodanova6_29|Ромоданова 6/29
// Without SvitloBot: 18.1|-|Ромоданова 6/29

const PREVIEW_PARAMETER =
  "18.1|Svitlobot_Romodanova6_29|Ромоданова 6/29";

// Preview options:
// medium, small, accessoryCircular, accessoryRectangular
const PREVIEW_FAMILY = "medium";

const TIME_ZONE = "Europe/Kyiv";

// Primary schedule source.
const SCHEDULE_URL =
  "https://raw.githubusercontent.com/uapowerguardkit/outage-data-ua/main/data/kyiv.json";

// Fallback source when the primary has no complete schedule for today.
const SCHEDULE_BACKUP_URL =
  "https://raw.githubusercontent.com/Baskerville42/outage-data-ua/main/data/kyiv.json";

const REFRESH_MINUTES = 10;
const MAX_EVENT_AGE_HOURS = 48;
const MAX_EVENT_AGE_MS = MAX_EVENT_AGE_HOURS * 3600000;

// ---------- Configuration ----------

const rawParameter =
  typeof args.widgetParameter === "string"
    ? args.widgetParameter.trim()
    : "";

const parameter = rawParameter ||
  (!config.runsInWidget ? PREVIEW_PARAMETER : "");

const settings = parseSettings(parameter);

const QUEUE = settings.queue || "";
const HOME = settings.home || "";

const LIVE_URL = settings.channel
  ? "https://t.me/s/" + settings.channel
  : null;

const COLORS = {
  on: "#30d158",
  off: "#ff453a",
  maybe: "#ff9f0a",
  technical: "#ff9f0a",
  unknown: "#596477"
};

const BAR_ON = "#4BA8F5";
const BAR_OFF = "#626A78";
const BAR_EMPTY = "#29313C";
const AXIS_LINE = "#8793A1";
const AXIS_TICK = "#B7C0CC";
const AXIS_LABEL = "#C8D0DB";

const now = new Date();
const kyiv = getKyivTime(now);

const WIDGET_FAMILY = config.widgetFamily || PREVIEW_FAMILY;

const IS_SMALL = WIDGET_FAMILY === "small";

const IS_ACCESSORY_CIRCULAR =
  WIDGET_FAMILY === "accessoryCircular";

const IS_ACCESSORY_RECTANGULAR =
  WIDGET_FAMILY === "accessoryRectangular";

const IS_LOCK_SCREEN =
  IS_ACCESSORY_CIRCULAR || IS_ACCESSORY_RECTANGULAR;

const STATUS_FONT = 11;
const DOT_SIZE = IS_SMALL ? 7 : 9;

let plan = null;
let actual = null;

// ---------- Load data ----------

if (settings.valid) {

  const [scheduleRaw, telegramRaw] = await Promise.all([
    loadTodaySchedule(kyiv.date, QUEUE),

    LIVE_URL
      ? loadText(
          LIVE_URL,
          "tg-" + settings.channel.toLowerCase(),
          isTelegramBody,
          false
        )
      : Promise.resolve(null)
  ]);

  // loadTodaySchedule already validates the day and queue.
  plan = scheduleRaw;

  if (!plan) {
    console.log(
      "Schedule: no valid data for " +
      kyiv.date +
      ", queue " +
      QUEUE +
      " (primary and backup)"
    );
  }

  if (telegramRaw) {
    try {

      actual = parseTelegram(telegramRaw, now, kyiv);

      if (!actual) {
        console.log("Telegram: no matching events");
      }

    } catch (error) {

      console.log("Telegram error: " + String(error));
    }
  }
}

// ---------- Current status ----------

const planState = plan
  ? statusAt(plan.intervals, kyiv.minutes)
  : "unknown";

const latest = actual ? actual.latest : null;

const isFresh = Boolean(
  latest &&
  now.getTime() - latest.postedAt <= MAX_EVENT_AGE_MS
);

const liveState = isFresh
  ? latest.status
  : "unknown";

// ---------- Widget setup ----------

const widget = new ListWidget();

if (!IS_LOCK_SCREEN) {
  widget.backgroundGradient = statusBackground(liveState);
}

widget.setPadding(0, 0, 0, 0);

if (settings.valid) {

  widget.url = settings.link ||
    "https://bezsvitla.com.ua/kyiv/cherha-" +
    QUEUE.replace(".", "-");
}

const HEADLINES = {
  on: "СВІТЛО Є",
  off: "СВІТЛА НЕМАЄ",
  technical: "ТЕХПЕРЕРВА"
};

const headline = !settings.valid
  ? "НАЛАШТУЙ ВІДЖЕТ"
  : (LIVE_URL && HEADLINES[liveState]) ||
    "СТАН НЕВІДОМИЙ";

// ---------- Layout by widget family ----------

if (IS_LOCK_SCREEN) {

  addLockScreenWidget(
    widget,
    liveState,
    settings.valid && Boolean(LIVE_URL)
  );

} else {

  // ---------- Main content ----------

  const content = widget.addStack();

  content.layoutVertically();

  content.setPadding(
    IS_SMALL ? 8 : 9,
    IS_SMALL ? 10 : 12,
    0,
    IS_SMALL ? 10 : 12
  );

  // ---------- Top headline ----------

  const titleRow = content.addStack();

  titleRow.layoutHorizontally();
  titleRow.centerAlignContent();
  titleRow.spacing = 0;

  const bulbSize = IS_SMALL ? 21 : 30;

  const bulb = titleRow.addImage(
    drawLockScreenBulb(liveState)
  );

  bulb.imageSize = new Size(bulbSize, bulbSize);

  titleRow.addSpacer();

  const titleText = addLabel(
    titleRow,
    headline,
    Font.boldSystemFont(IS_SMALL ? 17 : 30),
    "#FFFFFF"
  );

  titleText.centerAlignText();
  titleText.lineLimit = 1;
  titleText.minimumScaleFactor = 0.60;

  titleRow.addSpacer();

  const balance = titleRow.addStack();

  balance.size = new Size(bulbSize, bulbSize);

  // ---------- Timeline area ----------

  widget.addSpacer();

  const scales = widget.addStack();

  scales.layoutVertically();

  scales.setPadding(
    0,
    IS_SMALL ? 10 : 12,
    1,
    IS_SMALL ? 10 : 12
  );

  if (!settings.valid) {

    // ---------- Initial setup ----------

    const hint = addLabel(
      scales,
      "Затисни віджет → Редагувати віджет → Parameter",
      Font.systemFont(IS_SMALL ? 9 : 11),
      "#CED4DE"
    );

    hint.lineLimit = IS_SMALL ? 3 : 2;

    scales.addSpacer(5);

    const reason = addLabel(
      scales,
      settings.error,
      Font.systemFont(IS_SMALL ? 9 : 10),
      "#FFD38E"
    );

    reason.lineLimit = 2;

    scales.addSpacer(4);

    addLabel(
      scales,
      "черга|канал|адреса",
      Font.systemFont(IS_SMALL ? 8 : 10),
      "#AAB4C2"
    );

  } else {

    // ---------- Scheduled status ----------

    addStatusRow(
      scales,
      "ЗА ГРАФІКОМ: " + planStatusText(planState),
      planState,
      STATUS_FONT,
      DOT_SIZE
    );

    scales.addSpacer(IS_SMALL ? 1 : 2);

    const chartWidth = IS_SMALL ? 128 : 300;

    const planChart = drawStrip(
      plan ? plan.intervals : null,
      kyiv.minutes,
      chartWidth,
      IS_SMALL,
      !LIVE_URL
    );

    addChartImage(scales, planChart, chartWidth);

    if (LIVE_URL) {

      scales.addSpacer(IS_SMALL ? 2 : 2);

      // ---------- Actual status ----------

      const actualRow = scales.addStack();

      actualRow.layoutHorizontally();
      actualRow.centerAlignContent();
      actualRow.spacing = IS_SMALL ? 3 : 4;

      addDot(actualRow, liveState, DOT_SIZE);

      const stateText = addLabel(
        actualRow,
        "ФАКТИЧНО: " + actualStatusText(liveState),
        Font.mediumSystemFont(STATUS_FONT),
        "#edf4fd"
      );

      stateText.lineLimit = 1;
      stateText.minimumScaleFactor = IS_SMALL ? 0.63 : 1;

      const eventText = latest
        ? "(Остання подія: " +
          formatDate(latest.date, !IS_SMALL) + " " +
          formatMinutes(latest.minutes) + ")"
        : "(Подій немає)";

      if (!IS_SMALL) {

        const event = addLabel(
          actualRow,
          eventText,
          Font.systemFont(12),
          "#b5c4d9"
        );

        event.lineLimit = 1;
        event.minimumScaleFactor = 0.6;

      } else {

        const event = addLabel(
          scales,
          eventText,
          Font.systemFont(12),
          "#b5c4d9"
        );

        event.lineLimit = 1;
        event.minimumScaleFactor = 0.73;
      }

      scales.addSpacer(IS_SMALL ? 1 : 2);

      const actualChart = drawStrip(
        actual ? actual.intervals : null,
        kyiv.minutes,
        chartWidth,
        IS_SMALL,
        true
      );

      addChartImage(scales, actualChart, chartWidth);

    } else {

      scales.addSpacer(4);

      addLabel(
        scales,
        "Фактичний стан не налаштовано",
        Font.systemFont(IS_SMALL ? 8 : 10),
        "#BBC2CC"
      );
    }
  }

  // ---------- Footer ----------

  const bottomDivider = widget.addStack();

  bottomDivider.size = new Size(0, 1);

  bottomDivider.backgroundColor =
    new Color("#A4ADBC", 0.20);

  const footer = widget.addStack();

  footer.layoutHorizontally();
  footer.centerAlignContent();

  footer.size = new Size(0, IS_SMALL ? 20 : 22);

  const footerInset = IS_SMALL ? 12 : 16;

  footer.setPadding(0, footerInset, 0, footerInset);

  if (settings.valid) {

    const address = addLabel(
      footer,
      HOME,
      Font.systemFont(IS_SMALL ? 8 : 10),
      "#C3CAD4"
    );

    address.lineLimit = 1;
    address.minimumScaleFactor = 0.55;

    footer.addSpacer();

    const queueLabel = addLabel(
      footer,
      "Черга " + QUEUE,
      Font.systemFont(IS_SMALL ? 8 : 10),
      "#D6DAE2"
    );

    queueLabel.lineLimit = 1;

  } else {

    addLabel(
      footer,
      "Kyiv Power Widget",
      Font.systemFont(IS_SMALL ? 8 : 10),
      "#C3CAD4"
    );
  }

  widget.addSpacer(IS_SMALL ? 4 : 5);
}

// ---------- Automatic refresh ----------

widget.refreshAfterDate = new Date(
  now.getTime() + REFRESH_MINUTES * 60000
);

if (config.runsInWidget) {

  Script.setWidget(widget);

} else if (IS_ACCESSORY_CIRCULAR) {

  await widget.presentAccessoryCircular();

} else if (IS_ACCESSORY_RECTANGULAR) {

  await widget.presentAccessoryRectangular();

} else if (IS_SMALL) {

  await widget.presentSmall();

} else {

  await widget.presentMedium();
}

Script.complete();

// ==================================================
// LOCK SCREEN WIDGETS
// Fixed-coordinate rendering
// ==================================================

function addLockScreenWidget(
  target,
  actualState,
  hasLiveSource
) {

  const state = hasLiveSource
    ? actualState
    : "unknown";

  const circular = IS_ACCESSORY_CIRCULAR;

  const width = circular ? 60 : 154;
  const height = 60;

  // Render the entire foreground as a single image.

  const canvas = new DrawContext();

  canvas.size = new Size(width, height);
  canvas.opaque = false;
  canvas.respectScreenScale = true;

  // ---------- Identical bulb proportions ----------

  const bulbSize = 50;
  const inset = 5;

  const bulbX = circular
    ? (width - bulbSize) / 2
    : inset;

  const bulbY = (height - bulbSize) / 2;

  canvas.drawImageInRect(
    drawLockScreenBulb(state),
    new Rect(
      bulbX,
      bulbY,
      bulbSize,
      bulbSize
    )
  );

  // ---------- Rectangular status text ----------

  if (!circular) {

    const text = lockScreenStatusText(
      state,
      hasLiveSource
    ).toUpperCase();

    const fontSize = !hasLiveSource
      ? 10.5
      : ({
          on: 12.5,
          off: 10.5,
          technical: 11,
          unknown: 9
        })[state] || 9;

    const textLeft = bulbX + bulbSize;
    const textRight = width - inset;

    const lineHeight = fontSize * 1.2;

    canvas.setFont(
      Font.mediumSystemFont(fontSize)
    );

    canvas.setTextColor(Color.white());

    canvas.setTextAlignedCenter();

    canvas.drawTextInRect(
      text,
      new Rect(
        textLeft,
        (height - lineHeight) / 2,
        textRight - textLeft,
        lineHeight + 3
      )
    );
  }

  // ---------- Widget container ----------

  target.addAccessoryWidgetBackground = false;

  target.addSpacer();

  const row = target.addStack();

  row.layoutHorizontally();
  row.centerAlignContent();
  row.spacing = 0;

  row.addSpacer();

  const tile = row.addStack();

  tile.layoutHorizontally();
  tile.centerAlignContent();

  tile.size = new Size(width, height);

  tile.cornerRadius = circular ? 18 : 15;

  tile.backgroundGradient = lockScreenGradient(state);

  tile.spacing = 0;

  tile.setPadding(0, 0, 0, 0);

  const graphic = tile.addImage(
    canvas.getImage()
  );

  graphic.imageSize = new Size(width, height);
  graphic.resizable = true;

  row.addSpacer();

  target.addSpacer();
}

function lockScreenStatusText(state, hasLiveSource) {

  if (!hasLiveSource) {
    return "Немає даних";
  }

  return ({
    on: "Світло є",
    off: "Світла немає",
    technical: "Техперерва",
    unknown: "Стан невідомий"
  })[state] || "Стан невідомий";
}

// ==================================================
// EXPRESSIVE LIGHT-BULB CHARACTER
// ==================================================

function drawLockScreenBulb(status) {

  const c = new DrawContext();

  c.size = new Size(80, 80);
  c.opaque = false;
  c.respectScreenScale = true;

  const on = status === "on";
  const off = status === "off";
  const technical = status === "technical";

  const glass = on
    ? "#FFD746"
    : technical
      ? "#D9B68A"
      : "#9FA5BA";

  const shadow = on
    ? "#EAA22A"
    : technical
      ? "#90745C"
      : "#666A82";

  const highlight = on
    ? "#FFF5AA"
    : technical
      ? "#EFE1C8"
      : "#E1D9EA";

  const ink = on
    ? "#503335"
    : "#252733";

  // ---------- Glow and light rays ----------

  if (on) {

    c.setFillColor(
      new Color("#FFEB66", 0.10)
    );

    c.fillEllipse(
      new Rect(12, 12, 56, 54)
    );

    c.setFillColor(
      new Color("#FFF59C", 0.12)
    );

    c.fillEllipse(
      new Rect(16, 16, 48, 46)
    );

    const rays = [
      [40, 3, 40, 10],
      [16, 12, 22, 18],
      [64, 12, 58, 18],
      [5, 30, 12, 33],
      [75, 30, 68, 33]
    ];

    for (const r of rays) {

      const line = new Path();

      line.move(new Point(r[0], r[1]));
      line.addLine(new Point(r[2], r[3]));

      c.addPath(line);

      c.setStrokeColor(
        new Color("#FFDB51")
      );

      c.setLineWidth(5);
      c.strokePath();

      c.setFillColor(
        new Color("#FFE77A")
      );

      c.fillEllipse(
        new Rect(
          r[0] - 2.5,
          r[1] - 2.5,
          5,
          5
        )
      );

      c.fillEllipse(
        new Rect(
          r[2] - 2.5,
          r[3] - 2.5,
          5,
          5
        )
      );
    }
  }

  // ---------- Glass silhouette ----------

  const shell = new Path();

  shell.move(new Point(40, 15));

  shell.addCurve(
    new Point(64, 39),
    new Point(55, 15),
    new Point(64, 25)
  );

  shell.addCurve(
    new Point(51, 57),
    new Point(64, 48),
    new Point(53, 50)
  );

  shell.addCurve(
    new Point(49, 62),
    new Point(50, 59),
    new Point(49, 62)
  );

  shell.addLine(new Point(31, 62));

  shell.addCurve(
    new Point(29, 57),
    new Point(31, 59),
    new Point(30, 59)
  );

  shell.addCurve(
    new Point(16, 39),
    new Point(26, 50),
    new Point(16, 47)
  );

  shell.addCurve(
    new Point(40, 15),
    new Point(16, 25),
    new Point(25, 15)
  );

  shell.closeSubpath();

  c.addPath(shell);

  c.setFillColor(new Color(shadow));
  c.fillPath();

  // ---------- Glass layers ----------

  c.setFillColor(new Color(glass));

  c.fillEllipse(
    new Rect(18, 17, 44, 43)
  );

  c.setFillColor(
    new Color(highlight, on ? 0.29 : 0.22)
  );

  c.fillEllipse(
    new Rect(22, 20, 30, 25)
  );

  c.setStrokeColor(
    new Color(highlight, 0.82)
  );

  c.setLineWidth(4);

  const shine = new Path();

  shine.move(new Point(25, 30));

  shine.addQuadCurve(
    new Point(32, 22),
    new Point(27, 24)
  );

  c.addPath(shine);
  c.strokePath();

  // ---------- Facial expression ----------

  c.setStrokeColor(new Color(ink));
  c.setLineWidth(3.1);

  for (const x of [26, 46]) {

    const eye = new Path();

    eye.move(new Point(x, 39));

    eye.addQuadCurve(
      new Point(x + 9, 39),
      new Point(x + 4.5, on ? 31 : 45)
    );

    c.addPath(eye);
    c.strokePath();
  }

  if (on) {

    // Pink cheeks.

    c.setFillColor(
      new Color("#F3A06A", 0.90)
    );

    c.fillEllipse(
      new Rect(21, 42, 7, 5)
    );

    c.fillEllipse(
      new Rect(52, 42, 7, 5)
    );

    // Happy mouth.

    c.setFillColor(
      new Color("#4B2932")
    );

    c.fillEllipse(
      new Rect(33, 44, 14, 10)
    );

    c.setFillColor(
      new Color("#FF7977")
    );

    c.fillEllipse(
      new Rect(37, 49, 7, 4)
    );

  } else {

    const mouth = new Path();

    mouth.move(new Point(33, 53));

    mouth.addQuadCurve(
      new Point(47, 53),
      new Point(40, off ? 45 : 53)
    );

    c.addPath(mouth);

    c.setStrokeColor(new Color(ink));
    c.setLineWidth(3.3);
    c.strokePath();
  }

  // ---------- Metallic screw base ----------

  const rings = [
    [27, 59, 26, 6, "#848A97"],
    [29, 64, 22, 6, "#636B7B"],
    [32, 69, 16, 6, "#4D5567"]
  ];

  for (const r of rings) {

    c.setFillColor(new Color(r[4]));

    const band = new Path();

    band.addRoundedRect(
      new Rect(r[0], r[1], r[2], r[3]),
      3,
      3
    );

    c.addPath(band);
    c.fillPath();

    c.setFillColor(
      new Color("#FFFFFF", 0.17)
    );

    c.fillEllipse(
      new Rect(
        r[0] + 2,
        r[1] + 0.7,
        r[2] - 4,
        1.8
      )
    );
  }

  // ---------- Additional state indicators ----------

  if (off) {

    c.setFont(
      Font.boldSystemFont(13)
    );

    c.setTextColor(
      new Color("#E2D5EA", 0.95)
    );

    c.drawTextInRect(
      "zZ",
      new Rect(55, 6, 23, 17)
    );

  } else if (technical) {

    c.setFont(
      Font.boldSystemFont(11)
    );

    c.setTextColor(
      new Color("#FFE1A5", 0.95)
    );

    c.drawTextInRect(
      "!",
      new Rect(67, 10, 10, 16)
    );
  }

  return c.getImage();
}

// ---------- Lock Screen background ----------

function lockScreenGradient(state) {

  const palettes = {
    on: [
      "#0AA66C",
      "#076E49",
      "#0E221E"
    ],
    off: [
      "#C7323B",
      "#682027",
      "#17191C"
    ],
    technical: [
      "#CA9036",
      "#725326",
      "#24201B"
    ],
    unknown: [
      "#566476",
      "#333B47",
      "#191C22"
    ]
  };

  const gradient = new LinearGradient();

  gradient.colors = (
    palettes[state] || palettes.unknown
  ).map(value => new Color(value));

  gradient.locations = [0, 0.45, 1];

  gradient.startPoint = new Point(0, 0);
  gradient.endPoint = new Point(0, 1);

  return gradient;
}

// ==================================================
// UI HELPERS
// ==================================================

function addDot(stack, state, diameter) {

  const dot = stack.addStack();

  dot.size = new Size(diameter, diameter);
  dot.cornerRadius = diameter / 2;
  dot.backgroundColor = new Color(colorFor(state));

  return dot;
}

function addStatusRow(
  target,
  text,
  state,
  fontSize,
  dotSize
) {

  const row = target.addStack();

  row.layoutHorizontally();
  row.centerAlignContent();
  row.spacing = 4;

  addDot(row, state, dotSize);

  const label = addLabel(
    row,
    text,
    Font.mediumSystemFont(fontSize),
    "#edf4fd"
  );

  label.lineLimit = 1;

  label.minimumScaleFactor =
    IS_SMALL ? 0.75 : 1;

  return row;
}

function planStatusText(state) {

  return ({
    on: "Світло є",
    off: "Світла немає",
    maybe: "Можливе відключення",
    unknown: "Немає даних"
  })[state] || "Немає даних";
}

function actualStatusText(state) {

  return ({
    on: "Світло є",
    off: "Світла немає",
    technical: "Техперерва",
    unknown: "Стан невідомий"
  })[state] || "Стан невідомий";
}

function addChartImage(target, image, width) {

  const graphic = target.addImage(image);

  graphic.imageSize = new Size(
    width,
    image.size.height
  );

  graphic.resizable = true;

  return graphic;
}

function addLabel(target, value, font, color) {

  const label = target.addText(value);

  label.font = font;
  label.textColor = new Color(color);

  return label;
}

function colorFor(status) {

  return COLORS[status] || COLORS.unknown;
}

// ---------- Home Screen background ----------

function statusBackground(status) {

  const palettes = {
    off: [
      "#DE293A",
      "#842434",
      "#30212B",
      "#161B23",
      "#111820"
    ],
    on: [
      "#239E56",
      "#206B47",
      "#263B33",
      "#181E23",
      "#111820"
    ],
    technical: [
      "#D6902B",
      "#815529",
      "#322C27",
      "#191D22",
      "#111820"
    ],
    unknown: [
      "#53647A",
      "#364352",
      "#222C38",
      "#171D25",
      "#111820"
    ]
  };

  const gradient = new LinearGradient();

  gradient.colors = (
    palettes[status] || palettes.unknown
  ).map(hex => new Color(hex));

  gradient.locations = [
    0,
    0.16,
    0.37,
    0.66,
    1
  ];

  gradient.startPoint = new Point(0, 0);
  gradient.endPoint = new Point(0, 1);

  return gradient;
}

// ---------- Legacy lightning drawer ----------

function drawLightning(status) {

  const canvas = new DrawContext();

  canvas.size = new Size(32, 36);
  canvas.opaque = false;
  canvas.respectScreenScale = true;

  if (status === "on") {

    const halo = [
      { pad: 0, alpha: 0.045 },
      { pad: 3, alpha: 0.075 },
      { pad: 6, alpha: 0.11 },
      { pad: 9, alpha: 0.13 }
    ];

    for (const ring of halo) {

      canvas.setFillColor(
        new Color("#FFD73A", ring.alpha)
      );

      canvas.fillEllipse(
        new Rect(
          ring.pad,
          2 + ring.pad,
          32 - 2 * ring.pad,
          32 - 2 * ring.pad
        )
      );
    }
  }

  const bolt = new Path();

  bolt.move(new Point(18, 1));
  bolt.addLine(new Point(7, 19));
  bolt.addLine(new Point(15, 19));
  bolt.addLine(new Point(12, 35));
  bolt.addLine(new Point(26, 14));
  bolt.addLine(new Point(18, 14));
  bolt.addLine(new Point(22, 1));
  bolt.closeSubpath();

  canvas.addPath(bolt);

  const boltColor =
    status === "on" ? "#FFDE38" :
    status === "off" ? "#C2C8D2" :
    status === "technical" ? "#D8C38A" :
    "#D3D8E0";

  canvas.setFillColor(
    new Color(boltColor)
  );

  canvas.fillPath();

  return canvas.getImage();
}

// ==================================================
// PARAMETER SETTINGS
// ==================================================

function parseSettings(raw) {

  if (!raw) {

    return {
      valid: false,
      error: "Parameter ще не заданий."
    };
  }

  const fields = raw.split("|")
    .map(value => value.trim());

  if (fields.length !== 3 && fields.length !== 4) {

    return {
      valid: false,
      error: "Вкажіть 3 поля через | (4-те, посилання, необов'язкове)."
    };
  }

  const queue = fields[0];
  const channelInput = fields[1];
  const home = fields[2];
  const link = fields[3] || null;

  if (!/^(?:[1-9]|[1-5]\d|60)\.[12]$/.test(queue)) {

    return {
      valid: false,
      error: "Некоректна черга. Приклад: 18.1"
    };
  }

  if (!home || home.length > 48) {

    return {
      valid: false,
      error: "Вкажіть адресу (до 48 символів)."
    };
  }

  let channel = null;

  if (channelInput && channelInput !== "-") {

    const match = channelInput.match(
      /^(?:@|https:\/\/t\.me\/(?:s\/)?)?([a-z0-9_]{5,32})\/?$/i
    );

    if (!match) {

      return {
        valid: false,
        error: "Некоректний Telegram-канал. Вкажіть username або -."
      };
    }

    channel = match[1];
  }

  if (
    link &&
    !/^https:\/\/bezsvitla\.com\.ua\/kyiv\/[a-z0-9\-\/_%?=&.]+$/i.test(link)
  ) {

    return {
      valid: false,
      error: "Посилання повинно бути на bezsvitla.com.ua/kyiv/."
    };
  }

  return {
    valid: true,
    queue,
    channel,
    home,
    link
  };
}

// ==================================================
// NETWORK REQUESTS AND CACHE
// ==================================================

async function loadText(
  url,
  cacheKey,
  isValid,
  useEtag
) {

  const fm = FileManager.local();

  const base = fm.joinPath(
    fm.libraryDirectory(),
    "kyiv-power-" + cacheKey
  );

  const path = base + ".cache";
  const etagPath = base + ".etag";

  let hasCache = false;

  try {

    hasCache = fm.fileExists(path);

  } catch (error) {

    hasCache = false;
  }

  try {

    const request = new Request(url);

    request.timeoutInterval = 15;

    if (
      useEtag &&
      hasCache &&
      fm.fileExists(etagPath)
    ) {

      request.headers = {
        "If-None-Match": fm.readString(etagPath)
      };
    }

    const body = await request.loadString();

    const status = request.response
      ? request.response.statusCode
      : 200;

    if (status === 304 && hasCache) {

      return fm.readString(path);
    }

    if (status !== 200) {

      throw new Error("HTTP " + status);
    }

    if (
      !body ||
      typeof body !== "string" ||
      !isValid(body)
    ) {

      throw new Error("Unexpected content");
    }

    try {

      fm.writeString(path, body);

      const etag = useEtag
        ? headerValue(request.response, "etag")
        : null;

      if (etag) {

        fm.writeString(etagPath, etag);

      } else if (fm.fileExists(etagPath)) {

        fm.remove(etagPath);
      }

    } catch (error) {

      console.log(
        "Cache write " + cacheKey + ": " + String(error)
      );
    }

    return body;

  } catch (error) {

    console.log(
      "Fetch " + cacheKey + ": " + String(error)
    );

    try {

      if (hasCache) {

        console.log("Using cached " + cacheKey);

        return fm.readString(path);
      }

    } catch (readError) {

      console.log(
        "Cache read " + cacheKey + ": " +
        String(readError)
      );
    }

    return null;
  }
}

function headerValue(response, name) {

  const headers = response && response.headers;

  if (!headers) return null;

  for (const key of Object.keys(headers)) {

    if (key.toLowerCase() === name) {

      return String(headers[key]);
    }
  }

  return null;
}

function isScheduleBody(body) {

  try {

    const json = JSON.parse(body);

    return Boolean(
      json &&
      json.regionId === "kyiv" &&
      json.fact
    );

  } catch (error) {

    return false;
  }
}

function isTelegramBody(body) {

  return body.indexOf(
    "tgme_widget_message_wrap"
  ) !== -1;
}

// ==================================================
// PLANNED SCHEDULE
// ==================================================

// Prefer the current primary source.
// If it is unavailable or has no complete schedule
// for the selected queue and Kyiv local date,
// automatically try the backup.
//
// Each repository has its own cache key.
// Never display yesterday's schedule as today's.

async function loadTodaySchedule(expectedDate, queue) {

  const sources = [
    {
      name: "primary",
      url: SCHEDULE_URL,
      cacheKey: "schedule-uapowerguardkit"
    },
    {
      name: "backup",
      url: SCHEDULE_BACKUP_URL,
      cacheKey: "schedule-baskerville42"
    }
  ];

  for (const source of sources) {

    const raw = await loadText(
      source.url,
      source.cacheKey,
      isScheduleBody,
      true
    );

    if (!raw) {

      console.log(
        "Schedule: " +
        source.name +
        " unavailable"
      );

      continue;
    }

    try {

      const parsed = parseSchedule(
        raw,
        expectedDate,
        queue
      );

      if (parsed) {

        console.log(
          "Schedule: using " +
          source.name +
          " for " +
          expectedDate +
          ", queue " +
          queue
        );

        return parsed;
      }

      console.log(
        "Schedule: " +
        source.name +
        " has no complete schedule for " +
        expectedDate +
        ", queue " +
        queue
      );

    } catch (error) {

      console.log(
        "Schedule: cannot parse " +
        source.name +
        ": " +
        String(error)
      );
    }
  }

  return null;
}

function parseSchedule(raw, expectedDate, queue) {

  const json = JSON.parse(raw);

  if (
    !json ||
    json.regionId !== "kyiv" ||
    !json.fact ||
    !json.fact.data
  ) {

    return null;
  }

  const days = json.fact.data;

  const primaryKey = String(
    json.fact.today || ""
  );

  const keys = [primaryKey].concat(
    Object.keys(days)
      .filter(key => key !== primaryKey)
  );

  let hours = null;

  for (const key of keys) {

    const seconds = Number(key);

    if (
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      !days[key]
    ) {

      continue;
    }

    if (
      getKyivTime(
        new Date(seconds * 1000)
      ).date !== expectedDate
    ) {

      continue;
    }

    hours = days[key]["GPV" + queue];

    if (hours) break;
  }

  if (!hours) return null;

  const types = {
    yes: ["on", "on"],
    no: ["off", "off"],
    maybe: ["maybe", "maybe"],
    first: ["off", "on"],
    second: ["on", "off"],
    mfirst: ["maybe", "on"],
    msecond: ["on", "maybe"]
  };

  const intervals = [];

  for (let hour = 1; hour <= 24; hour++) {

    const halves = types[
      hours[String(hour)]
    ];

    if (!halves) return null;

    for (let half = 0; half < 2; half++) {

      const start =
        (hour - 1) * 60 + half * 30;

      appendInterval(
        intervals,
        start,
        start + 30,
        halves[half]
      );
    }
  }

  return isFullDay(intervals)
    ? { intervals }
    : null;
}

// ==================================================
// ACTUAL EVENTS FROM TELEGRAM
// ==================================================

function parseTelegram(
  html,
  referenceTime,
  today
) {

  if (typeof html !== "string") {

    return null;
  }

  const blocks = html.split(
    "tgme_widget_message_wrap"
  );

  const events = [];
  const refMs = referenceTime.getTime();

  for (let i = 1; i < blocks.length; i++) {

    const block = blocks[i];

    const stamp = block.match(
      /<time\b[^>]*datetime="([^"]+)"/i
    );

    const content =
      block.match(
        /class="tgme_widget_message_text[^"]*\bjs-message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i
      ) ||
      block.match(
        /tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/i
      );

    if (!stamp || !content) continue;

    const posted = new Date(stamp[1]);
    const postedAt = posted.getTime();

    if (
      !Number.isFinite(postedAt) ||
      postedAt > refMs
    ) {

      continue;
    }

    const intro = htmlToText(
      content[1]
    ).slice(0, 350);

    let status = null;

    if (
      /світло\s+з['’ʼ]явилося/i.test(intro)
    ) {

      status = "on";

    } else if (
      /світло\s+зникло/i.test(intro)
    ) {

      status = "off";

    } else if (
      /канал зупинено на технічну перерву|систему світлобот деактивовано/i.test(intro)
    ) {

      status = "technical";
    }

    if (!status) continue;

    const local = getKyivTime(posted);

    const timeMatch = intro.match(
      /\b(\d{1,2}:[0-5]\d)\s*Світло\s+(?:зникло|з['’ʼ]явилося)/i
    );

    const explicitMinutes = timeMatch
      ? parseMinutes(timeMatch[1])
      : null;

    const minutes = explicitMinutes === null
      ? local.minutes
      : explicitMinutes;

    let date = local.date;

    if (
      explicitMinutes !== null &&
      explicitMinutes > local.minutes + 600
    ) {

      date = getKyivTime(
        new Date(postedAt - 86400000)
      ).date;
    }

    events.push({
      date,
      minutes,
      status,
      postedAt
    });
  }

  if (!events.length) return null;

  events.sort((a, b) =>
    a.date.localeCompare(b.date) ||
    a.minutes - b.minutes ||
    a.postedAt - b.postedAt
  );

  const recent = events.filter(e =>
    e.date < today.date ||
    (
      e.date === today.date &&
      e.minutes <= today.minutes
    )
  );

  if (!recent.length) return null;

  const isFreshEvent = e =>
    refMs - e.postedAt <= MAX_EVENT_AGE_MS;

  const latest = recent[recent.length - 1];

  const previous = recent.filter(
    e => e.date < today.date
  );

  const before = previous.length
    ? previous[previous.length - 1]
    : null;

  let status =
    before && isFreshEvent(before)
      ? before.status
      : "unknown";

  let cursor = 0;

  const intervals = [];

  for (
    const event of recent.filter(
      e => e.date === today.date
    )
  ) {

    appendInterval(
      intervals,
      cursor,
      event.minutes,
      status
    );

    cursor = event.minutes;
    status = event.status;
  }

  appendInterval(
    intervals,
    cursor,
    today.minutes,
    isFreshEvent(latest)
      ? status
      : "unknown"
  );

  return {
    latest,
    intervals
  };
}

// ==================================================
// INTERVAL HELPERS
// ==================================================

function appendInterval(
  list,
  start,
  end,
  status
) {

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start >= end
  ) {

    return;
  }

  const last = list.length
    ? list[list.length - 1]
    : null;

  if (
    last &&
    last.end === start &&
    last.status === status
  ) {

    last.end = end;

  } else {

    list.push({
      start,
      end,
      status
    });
  }
}

function isFullDay(intervals) {

  if (!intervals.length) {

    return false;
  }

  let end = 0;

  for (const part of intervals) {

    if (
      part.start !== end ||
      part.end <= part.start ||
      part.end > 1440
    ) {

      return false;
    }

    end = part.end;
  }

  return end === 1440;
}

function statusAt(intervals, minute) {

  for (const part of intervals) {

    if (
      part.start <= minute &&
      minute < part.end
    ) {

      return part.status;
    }
  }

  return "unknown";
}

// ==================================================
// HTML PROCESSING
// ==================================================

function htmlToText(html) {

  return html
    .replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/gi,
      " "
    )
    .replace(
      /<style\b[^>]*>[\s\S]*?<\/style>/gi,
      " "
    )
    .replace(
      /<br\s*\/?>|<\/p\s*>|<\/div\s*>/gi,
      "\n"
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(
      /&#x([0-9a-f]+);/gi,
      (_, n) => String.fromCodePoint(
        parseInt(n, 16)
      )
    )
    .replace(
      /&#(\d+);/g,
      (_, n) => String.fromCodePoint(
        Number(n)
      )
    )
    .replace(/[ \t]+/g, " ")
    .trim();
}

// ==================================================
// DATE AND TIME
// ==================================================

function getKyivTime(date) {

  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }
  ).formatToParts(date);

  const values = {};

  for (const part of parts) {

    if (part.type !== "literal") {

      values[part.type] = part.value;
    }
  }

  return {

    date:
      values.year + "-" +
      values.month + "-" +
      values.day,

    minutes:
      Number(values.hour) * 60 +
      Number(values.minute)
  };
}

function parseMinutes(value) {

  if (
    !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value)
  ) {

    return null;
  }

  const parts = value.split(":");

  return Number(parts[0]) * 60 +
    Number(parts[1]);
}

function formatMinutes(minutes) {

  return (
    "0" + Math.floor(minutes / 60)
  ).slice(-2) + ":" + (
    "0" + minutes % 60
  ).slice(-2);
}

function formatDate(date, withYear) {

  const parts = date.split("-");

  return parts[2] + "." + parts[1] +
    (withYear ? "." + parts[0] : "");
}

// ==================================================
// TIMELINE RENDERING
// ==================================================

function drawStrip(
  intervals,
  minute,
  width,
  small,
  showAxis
) {

  const c = new DrawContext();

  const barHeight = small ? 10 : 12;
  const barY = 1;
  const axisY = small ? 12 : 14;

  const scale = Device.screenScale();

  const snap = value =>
    Math.round(value * scale) / scale;

  c.size = new Size(
    width,
    showAxis
      ? (small ? 27 : 29)
      : (small ? 12 : 14)
  );

  c.opaque = false;
  c.respectScreenScale = true;

  // ---------- Timeline background ----------

  c.setFillColor(new Color(BAR_EMPTY));

  c.fillRect(
    new Rect(
      0,
      barY,
      width,
      barHeight
    )
  );

  // ---------- Timeline intervals ----------

  if (intervals) {

    for (const part of intervals) {

      if (part.end <= part.start) {

        continue;
      }

      const color =
        part.status === "on" ? BAR_ON :
        part.status === "off" ? BAR_OFF :
        part.status === "maybe" ? COLORS.maybe :
        null;

      if (!color) continue;

      const x0 = snap(
        part.start / 1440 * width
      );

      const x1 = snap(
        part.end / 1440 * width
      );

      if (x1 <= x0) continue;

      c.setFillColor(new Color(color));

      c.fillRect(
        new Rect(
          x0,
          barY,
          x1 - x0,
          barHeight
        )
      );

      if (part.status === "on") {

        c.setFillColor(
          new Color("#d5ecff", 0.19)
        );

        c.fillRect(
          new Rect(
            x0,
            barY,
            x1 - x0,
            1
          )
        );
      }
    }
  }

  // ---------- Current time marker ----------

  if (
    Number.isInteger(minute) &&
    minute >= 0 &&
    minute < 1440
  ) {

    const marker = Math.max(
      0,
      Math.min(
        width - 2,
        minute / 1440 * width - 1
      )
    );

    c.setFillColor(
      new Color("#44c9ff", 0.32)
    );

    c.fillRect(
      new Rect(
        Math.max(0, marker - 2),
        0,
        6,
        barY * 2 + barHeight
      )
    );

    c.setFillColor(Color.white());

    c.fillRect(
      new Rect(
        marker,
        0,
        2,
        barY * 2 + barHeight
      )
    );
  }

  // ---------- Time axis ----------

  if (showAxis) {

    c.setFillColor(new Color(AXIS_LINE));

    c.fillRect(
      new Rect(
        0,
        axisY,
        width,
        1
      )
    );

    const labelWidth = 16;

    for (
      let hour = 0;
      hour <= 24;
      hour += small ? 2 : 1
    ) {

      const x = Math.min(
        width - 1,
        Math.round(hour / 24 * width)
      );

      const major =
        hour % (small ? 12 : 4) === 0;

      c.setFillColor(
        new Color(
          major ? AXIS_TICK : AXIS_LINE
        )
      );

      c.fillRect(
        new Rect(
          x,
          axisY,
          1,
          major ? 5 : 3
        )
      );
    }

    // ---------- Time labels ----------

    c.setFont(
      Font.systemFont(small ? 7 : 8)
    );

    c.setTextColor(
      new Color(AXIS_LABEL)
    );

    const hours = small
      ? [0, 12, 24]
      : [0, 4, 8, 12, 16, 20, 24];

    const edgeInset = 1;

    for (const hour of hours) {

      const x = hour / 24 * width;

      const labelX =
        hour === 0
          ? edgeInset
          : hour === 24
            ? width - labelWidth - edgeInset
            : x - labelWidth / 2;

      if (hour === 0) {

        c.setTextAlignedLeft();

      } else if (hour === 24) {

        c.setTextAlignedRight();

      } else {

        c.setTextAlignedCenter();
      }

      c.drawTextInRect(
        String(hour).padStart(2, "0"),
        new Rect(
          labelX,
          axisY + 5,
          labelWidth,
          9
        )
      );
    }

    c.setTextAlignedLeft();
  }

  return c.getImage();
}
