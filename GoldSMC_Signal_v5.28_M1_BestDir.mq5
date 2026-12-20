//+------------------------------------------------------------------+
//| GoldSMC_Signal_v5.28_M1.mq5  (v5.27 + TV v5.26 BestDir signal rules)   |
//| MT5 version of the TradingView "GoldSMC All Signals v5.21        |
//| Forecast" script. Signal-only Expert Advisor: it NEVER trades.   |
//| Signals (trend + candle + range SPR/SOS/UTD/SOW), live Entry/SL/ |
//| TP boxes, HH/HL/LH/LL, BOS/CHoCH, FVG, order blocks, star boxes, |
//| market direction panel + forecast, and Telegram alerts.          |
//| Not compiled by the author: compile in MetaEditor and test on a  |
//| demo chart first.                                                |
//+------------------------------------------------------------------+
#property copyright "GoldSMC"
#property version   "5.28"
#property strict

enum ENUM_PRESET { PRESET_AUTO = 0, PRESET_M1 = 1, PRESET_ORIG = 2 };

input group "Preset"
input ENUM_PRESET InpPreset   = PRESET_AUTO;   // Auto = 1-minute settings on M1, original settings above M1
input int    InpBars          = 1500;          // Bars loaded (smaller = lighter)
input group "Original settings (M5 and higher)"
input int    InpEmaFastO      = 50;
input int    InpEmaSlowO      = 200;
input int    InpMinGapO       = 40;
input group "M1 scalp settings"
input int    InpEmaFastM1     = 34;
input int    InpEmaSlowM1     = 144;
input int    InpMinGapM1      = 18;
input double InpVolM1         = 1.35;          // volume at least (x 20-bar average)
input double InpBodyM1        = 0.32;          // candle body at least (x ATR)
input double InpMaxExtM1      = 1.8;           // max distance from fast EMA (x ATR)
input double InpMinRiskM1     = 1.0;           // min stop distance (x ATR)
input double InpSpreadBuf     = 0.30;          // spread / slippage buffer added to the stop ($)
input int    InpHtfLen        = 250;           // higher-trend EMA (about the M5 50 EMA)
input bool   InpUseSess       = false;         // only signal inside the session below
input int    InpSessStartH    = 7;             // server hour
input int    InpSessEndH      = 20;            // server hour
input group "Levels"
input int    InpAtrLen        = 14;
input double InpTp1R          = 1.0;
input double InpTp2R          = 1.8;
input double InpTp3R          = 2.8;
input int    InpLineLen       = 12;            // short lines of older signals (bars)
input group "Clean chart"
input bool   InpTheme         = true;          // white background, no grid, teal / red candles

input bool   InpFill          = true;          // fill the boxes (off = outline only)
input bool   InpActiveRange   = false;         // draw the active range box
input group "Live signal"
input int    InpBoxLen       = 6;             // Entry / SL / TP boxes and lines length (bars from the signal candle)
input int    InpLiveExt       = 15;            // boxes / labels run this many bars right of the last bar
input bool   InpShowBoxes     = true;
input bool   InpTrailSl       = true;          // TP1 hit: SL to Entry, TP2 hit: SL to TP1
input double InpLblSep        = 0.7;           // min price gap between labels (x ATR)
input group "Forecast"
input bool   InpShowFc        = true;
input int    InpFcBars        = 12;
input int    InpFcLen         = 30;
input double InpFcDamp        = 0.5;
input group "Live structure and FVG"
input bool   InpShowStr       = true;
input int    InpSwLen         = 5;
input bool   InpStrBox        = false;
input double InpStrBoxAtr     = 0.6;
input int    InpStrPrev       = 1;             // previous swing levels kept per side
input bool   InpStrLbl        = true;
input int    InpStrLblMax     = 6; 
input int    InpStrGap        = 8;
input bool   InpShowFvg       = true;
input double InpFvgMin        = 0.15;          // smallest FVG (x ATR)
input int    InpFvgKeep       = 2;             // FVG boxes kept per side
input group "Telegram"
input bool   InpTgOn          = true;
input string InpTgToken       = "";            // bot token from @BotFather (keep private)
input string InpTgChatId      = "";            // chat or channel id
input bool   InpTgHtml        = true;          // HTML formatted messages
input bool   InpTgTargets     = true;          // also send TP1 / TP2 / TP3 / SL hit messages
input bool   InpTgTest        = true;          // send one test message when the EA starts
input group "Strong filters"
input bool   InpNeedCdl       = true;          // require candle pattern (engulf / hammer / star) or range clue
input bool   InpNeedClose     = true;          // require strong close location
input double InpCloseLoc      = 0.60;          // close location min (0-1)
input bool   InpNeedHtf       = true;          // require higher-trend EMA side (M1 mode)
input group "Range (SPR / SOS / UTD / SOW)"
input bool   InpRangeOn       = true;          // range patterns as extra signals
input int    InpAccLen        = 30;            // range look-back bars
input double InpAccMaxAtr     = 4.0;           // max range height (x ATR)
input double InpAccMinBody    = 0.50;          // SOS / SOW breakout body (x ATR)
input bool   InpRangeBoost    = true;          // SPR/UTD/SOS/SOW count as strong clues
input bool   InpRangeExcl     = true;          // range window = bars BEFORE the signal bar
input bool   InpRangeBoxes    = true;          // box at every range signal
input int    InpRangeKeep     = 2;
input int    InpBoxExt        = 20;            // box extend to the right (bars)
input group "Resistance / support"
input bool   InpShowSR        = true;          // draw price resistance / support lines
input int    InpSrLen         = 10;            // pivot length (bars each side)
input double InpSrTol         = 0.5;           // merge levels closer than (x ATR)
input int    InpSrMaxSide     = 3;             // levels shown above / below price
input int    InpSrMinTouch    = 1;             // min touches to show
input int    InpSrExtend      = 25;            // line length to the right (bars)
input int    InpSrWidth       = 2;
input bool   InpSrZone        = true;          // thin shaded zone around each level
input int    InpSrHist        = 400;           // max bars back a level may start
input group "EMA lines"
input bool   InpEmaLines      = true;          // draw fast EMA, slow EMA and higher-trend EMA with a label on each
input int    InpEmaBars       = 250;           // bars of EMA line drawn
input int    InpEmaLblOff     = 10;            // labels sit this many bars right of the last bar
input group "Liquidity sweep icons"
input bool   InpShowSweep     = true;          // icon on a sweep high (red) / sweep low (green)
input bool   InpSweepRange    = true;          // range sweeps count too (UTD = sweep high, SPR = sweep low)
input bool   InpSweepWord     = true;          // write the word Sweep in the icon
input int    InpSweepGap      = 8;             // sweeps closer than this (bars) are combined: keep the highest high / lowest low
input int    InpSweepBars     = 300;           // look-back (bars)
input group "EMA 50 / 200 and body size"
input int    InpCmpFast       = 50;            // compared EMA (fast)
input int    InpCmpSlow       = 200;           // compared EMA (slow)
input group "Best direction (TradingView v5.26 BestDir)"
input bool   InpBestOn        = true;          // master switch for this group
input bool   InpDirGate       = true;          // block a signal when the market bias is against it by at least the value below
input double InpDirGateMin    = 10.0;          // (score)
input bool   InpSameDir       = true;          // signal MUST agree with the market bias (BUY bias > 0, SELL bias < 0)
input bool   InpStructGate    = true;          // no BUY in LH+LL structure / no SELL in HH+HL, unless a BOS/CHoCH just happened
input bool   InpEmaAlign      = true;          // BUY only if EMA 50 > EMA 200 (and fast > slow), SELL only if below
input int    InpConfirmBars   = 2;             // last N closes must step in the signal direction (1 = off, 2-4)
input bool   InpPullback      = false;         // add pullback entries with the trend (tag PBK). Off = fewer wrong signals
input double InpPbTol         = 0.35;          // pullback: price touched the fast EMA within (x ATR)
input int    InpPbBars        = 4;             // pullback: touch within the last N bars
input double InpPbVolMin      = 1.0;           // pullback: volume at least (x average)
input double InpPbBiasMin     = 25.0;          // pullback: market bias at least (same side)
input group "Signal quality"
input int    InpMinQ          = 8;             // skip signals below this quality (0 = show every signal, quality is 0-10)
input int    InpQHi           = 7;             // quality at or above this = solid signal box, below = paler box
input group "Candle names"
input bool   InpShowPat       = true;          // names: BEN HAM MOS / BRE SHS EVS / SPR SOS UTD SOW
input bool   InpCdlMajor      = false;         // only major (engulf / star / range)
input int    InpPatBars       = 40;            // name the last N bars
input group "BOS / order blocks / stars"
input bool   InpShowBos       = true;          // BOS / CHoCH labels
input bool   InpShowOb        = true;          // simple order block after BOS / CHoCH
input int    InpObLook        = 12;
input int    InpObKeep        = 2;
input bool   InpShowStar      = true;          // morning / evening star boxes
input int    InpStarKeep      = 2;
input group "Market direction"
input bool   InpShowDir       = true;          // direction panel
input ENUM_BASE_CORNER InpDirCorner = CORNER_LEFT_UPPER;
input ENUM_TIMEFRAMES InpDirTf = PERIOD_M15;   // higher timeframe for direction
input int    InpDirFast       = 50;
input int    InpDirSlow       = 200;
input double InpDirStrong     = 55.0;
input double InpDirWeak       = 25.0;
input bool   InpFcUseBias     = true;          // forecast follows the direction score
input double InpFcBiasW       = 0.10;          // move per bar at score 100 (x ATR)
input group "Refresh"
input int    InpRefreshSec    = 5;             // auto refresh every N seconds (0 = only on ticks / new bars)
input group "Other alerts"
input bool   InpPopup         = true;
input bool   InpPush          = false;

#define PFX "GSMC5_"
#define P_BEN 1
#define P_HAM 2
#define P_MOS 4
#define P_SOS 8
#define P_BRE 16
#define P_SHS 32
#define P_EVS 64
#define P_SOW 128
#define P_UTD 256
#define P_SPR 512

struct Sig
  {
   int      bar;
   datetime t;
   bool     buy;
   double   e, sl, t1, t2, t3;
   bool     h1, h2, h3;
   int      st;          // 0 running, -1 stopped, 3 all targets done
   string   tag;         // pattern tags at the signal
   int      q;           // signal quality 0-10
   string   qd;          // which of the 10 checks passed
  };

struct Sent
  {
   datetime t;
   int      mask;        // 1 signal, 2 TP1, 4 TP2, 8 TP3, 16 SL
  };

MqlRates g_r[];
int      g_n = 0;
datetime g_emaBar = 0;
double   g_c1[], g_c2[];   // EMA 50 / 200 (compare)
double   g_ef[], g_es[], g_eh[], g_atr[], g_va[], g_rs[];
Sig      g_sig[];        // last 8 signals
int      g_ns = 0;
Sig      g_all[];        // every signal in the loaded bars (arrows)
int      g_na = 0;
Sent     g_sent[64];
int      g_nsent = 0;
bool     g_init = false;
datetime g_lastBar = 0;
int      g_tmr = 0;
string   g_tgStatus = "";

// resistance / support levels
double   g_srP[]; int g_srB[]; int g_srT[]; int g_nsr = 0;
// BOS / OB / stars / range boxes
int      g_bosB[]; bool g_bosU[]; bool g_bosC[]; int g_nbos = 0;
int      g_obB[]; double g_obT[], g_obL[]; bool g_obU[]; int g_nob = 0;
int      g_stB[]; double g_stT[], g_stL[]; bool g_stU[]; bool g_stA[]; int g_nst = 0;
int      g_rgB[]; double g_rgH[], g_rgL[]; string g_rgT[]; bool g_rgU[]; int g_nrg = 0;
// market direction
double   g_bias = 0; int g_agree = 0; string g_biasTxt = "NEUTRAL"; double g_cc[7]; double g_rsi = 50; bool g_inRange = false;
int      g_hF = INVALID_HANDLE, g_hS = INVALID_HANDLE;
double   g_hiR = 0, g_loR = 0;
// swing lists
double   g_shP[]; int g_shB[]; bool g_shT[]; int g_nsh = 0;
double   g_slP[]; int g_slB[]; bool g_slT[]; int g_nsl = 0;
// fvg lists
double   g_fvT[], g_fvB[]; int g_fvX[]; bool g_fvU[]; bool g_fvL[]; int g_nfv = 0;

//--- helpers ------------------------------------------------------
bool UseM1()
  {
   if(InpPreset == PRESET_M1) return true;
   if(InpPreset == PRESET_ORIG) return false;
   return PeriodSeconds() <= 60;
  }
string Fmt(const double p) { return DoubleToString(p, _Digits); }
string HtmlEsc(const string t)
  {
   string r = t;
   StringReplace(r, "&", "&amp;");
   StringReplace(r, "<", "&lt;");
   StringReplace(r, ">", "&gt;");
   return r;
  }
string UrlEnc(const string s)
  {
   uchar b[];
   int n = StringToCharArray(s, b, 0, WHOLE_ARRAY, CP_UTF8);
   if(n > 0) ArrayResize(b, n - 1);
   string o = "";
   for(int i = 0; i < ArraySize(b); i++)
     {
      uchar c = b[i];
      if((c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c == '-' || c == '_' || c == '.' || c == '~')
         o += CharToString(c);
      else
         o += StringFormat("%%%02X", c);
     }
   return o;
  }
bool SendTelegram(const string text, const bool html)
  {
   if(!InpTgOn || InpTgToken == "" || InpTgChatId == "") return false;
   if(MQLInfoInteger(MQL_TESTER)) return false;
   string url = "https://api.telegram.org/bot" + InpTgToken + "/sendMessage";
   string body = "chat_id=" + UrlEnc(InpTgChatId) + (html ? "&parse_mode=HTML" : "") + "&text=" + UrlEnc(text);
   uchar post[];
   int n = StringToCharArray(body, post, 0, WHOLE_ARRAY, CP_UTF8);
   if(n > 0) ArrayResize(post, n - 1);
   uchar res[];
   string rh;
   ResetLastError();
   int code = WebRequest("POST", url, "Content-Type: application/x-www-form-urlencoded\r\n", 7000, post, res, rh);
   if(code == -1)
     {
      int err = GetLastError();
      g_tgStatus = "Telegram error " + IntegerToString(err) + (err == 4014 ? " - add https://api.telegram.org in Tools > Options > Expert Advisors" : "");
      Print(g_tgStatus);
      return false;
     }
   string reply = CharArrayToString(res, 0, WHOLE_ARRAY, CP_UTF8);
   if(code != 200)
     {
      g_tgStatus = "Telegram HTTP " + IntegerToString(code) + " " + reply;
      Print(g_tgStatus);
      return false;
     }
   g_tgStatus = "Telegram OK";
   return true;
  }
void Notify(const string plain, const string html)
  {
   if(InpPopup) Alert(plain);
   if(InpPush) SendNotification(plain);
   if(InpTgOn)
     {
      if(InpTgHtml && html != "") SendTelegram(html, true);
      else SendTelegram(plain, false);
     }
  }
int SentIdx(const datetime t)
  {
   for(int i = 0; i < g_nsent; i++)
      if(g_sent[i].t == t) return i;
   if(g_nsent >= 64)
     {
      for(int k = 1; k < 64; k++) g_sent[k - 1] = g_sent[k];
      g_nsent = 63;
     }
   g_sent[g_nsent].t = t;
   g_sent[g_nsent].mask = 0;
   g_nsent++;
   return g_nsent - 1;
  }
datetime Tf(const int k) { return g_r[g_n - 1].time + (datetime)((long)k * PeriodSeconds()); }

//--- drawing primitives ---------------------------------------------
void Tline(const string nm, datetime t1, double p1, datetime t2, double p2, color c, int w, ENUM_LINE_STYLE st, bool ray)
  {
   string n = PFX + nm;
   if(ObjectFind(0, n) < 0) ObjectCreate(0, n, OBJ_TREND, 0, t1, p1, t2, p2);
   ObjectSetInteger(0, n, OBJPROP_COLOR, c);
   ObjectSetInteger(0, n, OBJPROP_WIDTH, w);
   ObjectSetInteger(0, n, OBJPROP_STYLE, st);
   ObjectSetInteger(0, n, OBJPROP_RAY_RIGHT, ray);
   ObjectSetInteger(0, n, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, n, OBJPROP_HIDDEN, true);
  }
void Rect(const string nm, datetime t1, double p1, datetime t2, double p2, color border, color fill, bool back, bool force = false, int w = 1)
  {
   string n = PFX + nm;
   if(ObjectFind(0, n) < 0) ObjectCreate(0, n, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
   bool fl = InpFill || force;
   ObjectSetInteger(0, n, OBJPROP_COLOR, fl ? fill : border);   // MT5 paints a filled rectangle with OBJPROP_COLOR
   ObjectSetInteger(0, n, OBJPROP_FILL, fl);
   ObjectSetInteger(0, n, OBJPROP_BGCOLOR, fill);
   ObjectSetInteger(0, n, OBJPROP_BACK, back);
   ObjectSetInteger(0, n, OBJPROP_WIDTH, w);
   ObjectSetInteger(0, n, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, n, OBJPROP_HIDDEN, true);
  }
void Txt(const string nm, datetime t, double p, const string s, color c, int fs, ENUM_ANCHOR_POINT anc, const string font = "Arial Bold")
  {
   string n = PFX + nm;
   if(ObjectFind(0, n) < 0) ObjectCreate(0, n, OBJ_TEXT, 0, t, p);
   ObjectSetString(0, n, OBJPROP_TEXT, s);
   ObjectSetString(0, n, OBJPROP_FONT, font);
   ObjectSetInteger(0, n, OBJPROP_COLOR, c);
   ObjectSetInteger(0, n, OBJPROP_FONTSIZE, fs);
   ObjectSetInteger(0, n, OBJPROP_ANCHOR, anc);
   ObjectSetInteger(0, n, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, n, OBJPROP_HIDDEN, true);
  }
void Arrow(const string nm, datetime t, double p, bool up, color c)
  {
   string n = PFX + nm;
   if(ObjectFind(0, n) < 0) ObjectCreate(0, n, up ? OBJ_ARROW_UP : OBJ_ARROW_DOWN, 0, t, p);
   ObjectSetInteger(0, n, OBJPROP_COLOR, c);
   ObjectSetInteger(0, n, OBJPROP_WIDTH, 2);
   ObjectSetInteger(0, n, OBJPROP_ANCHOR, up ? ANCHOR_TOP : ANCHOR_BOTTOM);
   ObjectSetInteger(0, n, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, n, OBJPROP_HIDDEN, true);
  }
// size of a text in pixels (same font as the label) and the price height / bar width it covers
void TextPx(const string text, const int fs, double &wPx, double &hPx)
  {
   uint w = 0, h = 0;
   TextSetFont("Arial Bold", -fs * 10);
   if(TextGetSize(text, w, h) && w > 0) { wPx = (double)w; hPx = (double)h; }
   else { wPx = StringLen(text) * fs * 0.95; hPx = fs * 1.6; }
   wPx = wPx * 1.08 + 12.0;       // side padding
   hPx = hPx + 8.0;               // top / bottom padding
  }
double TagHeight(const string text, const int fs)
  {
   double w, h;
   TextPx(text, fs, w, h);
   double pxH = (double)ChartGetInteger(0, CHART_HEIGHT_IN_PIXELS);
   double prng = ChartGetDouble(0, CHART_PRICE_MAX) - ChartGetDouble(0, CHART_PRICE_MIN);
   return prng / MathMax(pxH, 1.0) * h;
  }
// text with a solid background box fitted to the text, centred on (t, yc)
void TagBoxC(const string nm, datetime t, double yc, const string text, color bgc, color fg, int fs)
  {
   double w, h;
   TextPx(text, fs, w, h);
   double pxW = (double)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS);
   double pxH = (double)ChartGetInteger(0, CHART_HEIGHT_IN_PIXELS);
   double bars = (double)ChartGetInteger(0, CHART_WIDTH_IN_BARS);
   double prng = ChartGetDouble(0, CHART_PRICE_MAX) - ChartGetDouble(0, CHART_PRICE_MIN);
   double halfSec = (w / 2.0) / MathMax(pxW, 1.0) * bars * PeriodSeconds();
   double halfP = prng / MathMax(pxH, 1.0) * h / 2.0;
   Rect(nm + "B", t - (datetime)halfSec, yc + halfP, t + (datetime)halfSec, yc - halfP, bgc, bgc, false, true);
   Txt(nm, t, yc, text, fg, fs, ANCHOR_CENTER, "Arial Bold");
  }
// "below" = box hangs under the anchor price, otherwise it sits on top of it
void TagBox(const string nm, datetime t, double price, const string text, color bgc, color fg, int fs, bool below)
  {
   double hh = TagHeight(text, fs);
   TagBoxC(nm, t, below ? price - hh / 2.0 : price + hh / 2.0, text, bgc, fg, fs);
  }
void DelAll(const string prefix)
  {
   for(int i = ObjectsTotal(0, 0, -1) - 1; i >= 0; i--)
     {
      string n = ObjectName(0, i, 0, -1);
      if(StringFind(n, prefix) == 0) ObjectDelete(0, n);
     }
  }

//--- indicator series ------------------------------------------------
void EmaSeries(const int len, double &out[])
  {
   ArrayResize(out, g_n);
   double k = 2.0 / (len + 1.0);
   out[0] = g_r[0].close;
   for(int i = 1; i < g_n; i++) out[i] = g_r[i].close * k + out[i - 1] * (1.0 - k);
  }
void AtrSeries(const int len)
  {
   ArrayResize(g_atr, g_n);
   double sum = 0;
   g_atr[0] = g_r[0].high - g_r[0].low;
   for(int i = 1; i < g_n; i++)
     {
      double tr = MathMax(g_r[i].high - g_r[i].low, MathMax(MathAbs(g_r[i].high - g_r[i - 1].close), MathAbs(g_r[i].low - g_r[i - 1].close)));
      if(i < len)
        {
         sum += tr;
         g_atr[i] = sum / i;
        }
      else if(i == len)
        {
         sum += tr;
         g_atr[i] = sum / len;
        }
      else
         g_atr[i] = (g_atr[i - 1] * (len - 1) + tr) / len;
     }
  }
void VolAvgSeries()
  {
   ArrayResize(g_va, g_n);
   double s = 0;
   for(int i = 0; i < g_n; i++)
     {
      s += (double)g_r[i].tick_volume;
      if(i >= 20) s -= (double)g_r[i - 20].tick_volume;
      g_va[i] = s / MathMin(i + 1, 20);
     }
  }

//--- candle + Wyckoff patterns ------------------------------------------
// RSI (Wilder) for every loaded bar, used by the signal quality score
void RsiSeries(const int len)
  {
   ArrayResize(g_rs, g_n);
   ArrayInitialize(g_rs, 50.0);
   if(g_n <= len + 1) return;
   double ag = 0, al = 0;
   for(int i = 1; i <= len; i++)
     {
      double d = g_r[i].close - g_r[i - 1].close;
      if(d > 0) ag += d; else al -= d;
     }
   ag /= len; al /= len;
   g_rs[len] = (al == 0) ? 100.0 : 100.0 - 100.0 / (1.0 + ag / al);
   for(int i = len + 1; i < g_n; i++)
     {
      double d = g_r[i].close - g_r[i - 1].close;
      ag = (ag * (len - 1) + (d > 0 ? d : 0.0)) / len;
      al = (al * (len - 1) + (d < 0 ? -d : 0.0)) / len;
      g_rs[i] = (al == 0) ? 100.0 : 100.0 - 100.0 / (1.0 + ag / al);
     }
  }

bool RangeAt(const int i, double &hi, double &lo)
  {
   int a = InpRangeExcl ? i - InpAccLen : i - InpAccLen + 1;
   int b = InpRangeExcl ? i - 1 : i;
   if(a < 0 || b >= g_n) return false;
   hi = -DBL_MAX; lo = DBL_MAX;
   for(int j = a; j <= b; j++)
     {
      hi = MathMax(hi, g_r[j].high);
      lo = MathMin(lo, g_r[j].low);
     }
   double h = hi - lo;
   return h > 0 && h <= InpAccMaxAtr * g_atr[i];
  }
int PatMask(const int i)
  {
   if(i < InpAccLen + 3 || i >= g_n) return 0;
   double o = g_r[i].open, h = g_r[i].high, l = g_r[i].low, c = g_r[i].close, a = g_atr[i];
   double rng = h - l;
   if(rng <= 0 || a <= 0) return 0;
   double body = MathAbs(c - o), up = h - MathMax(o, c), lo = MathMin(o, c) - l;
   double o1 = g_r[i - 1].open, c1 = g_r[i - 1].close, o2 = g_r[i - 2].open, c2 = g_r[i - 2].close;
   double b1 = MathAbs(c1 - o1), b2 = MathAbs(c2 - o2);
   int m = 0;
   if(c > o && c1 < o1 && c >= o1 && o <= c1 && body > b1) m |= P_BEN;
   if(c < o && c1 > o1 && c <= o1 && o >= c1 && body > b1) m |= P_BRE;
   if(lo >= 0.6 * rng && up <= 0.2 * rng && body <= 0.4 * rng) m |= P_HAM;
   if(up >= 0.6 * rng && lo <= 0.2 * rng && body <= 0.4 * rng) m |= P_SHS;
   if(c2 < o2 && b2 > 0.5 * a && b1 < 0.3 * b2 && c > o && c > (o2 + c2) / 2) m |= P_MOS;
   if(c2 > o2 && b2 > 0.5 * a && b1 < 0.3 * b2 && c < o && c < (o2 + c2) / 2) m |= P_EVS;
   if(InpRangeOn)
     {
      double hiR, loR;
      if(RangeAt(i, hiR, loR))
        {
         if(l < loR && c > loR && c > o) m |= P_SPR;
         if(c > hiR && c > o && body >= InpAccMinBody * a) m |= P_SOS;
         if(h > hiR && c < hiR && c < o) m |= P_UTD;
         if(c < loR && c < o && body >= InpAccMinBody * a) m |= P_SOW;
        }
     }
   return m;
  }
string PatNames(const int m)
  {
   string s = "";
   if((m & P_BEN) != 0) s += "BEN ";
   if((m & P_HAM) != 0) s += "HAM ";
   if((m & P_MOS) != 0) s += "MOS ";
   if((m & P_SPR) != 0) s += "SPR ";
   if((m & P_SOS) != 0) s += "SOS ";
   if((m & P_BRE) != 0) s += "BRE ";
   if((m & P_SHS) != 0) s += "SHS ";
   if((m & P_EVS) != 0) s += "EVS ";
   if((m & P_UTD) != 0) s += "UTD ";
   if((m & P_SOW) != 0) s += "SOW ";
   return s;
  }
string TagL(const int m)
  {
   if((m & P_SPR) != 0) return "SPR";
   if((m & P_SOS) != 0) return "SOS";
   if((m & P_BEN) != 0) return "BEN";
   if((m & P_HAM) != 0) return "HAM";
   if((m & P_MOS) != 0) return "MOS";
   return "STR";
  }
string TagS(const int m)
  {
   if((m & P_UTD) != 0) return "UTD";
   if((m & P_SOW) != 0) return "SOW";
   if((m & P_BRE) != 0) return "BRE";
   if((m & P_SHS) != 0) return "SHS";
   if((m & P_EVS) != 0) return "EVS";
   return "STR";
  }
string PatTag(const int m, const int i)
  {
   double rng = g_r[i].high - g_r[i].low;
   double clv = rng > 0 ? (g_r[i].close - g_r[i].low) / rng : 0.5;
   return PatNames(m) + "CL " + IntegerToString((int)MathRound(clv * 100)) + "%";
  }

//--- signal tracking on closed bars -----------------------------------
void TrackBar(Sig &s, const double hi, const double lo)
  {
   if(s.st != 0) return;
   bool slHit = s.buy ? lo <= s.sl : hi >= s.sl;
   bool n1 = s.buy ? hi >= s.t1 : lo <= s.t1;
   bool n2 = s.buy ? hi >= s.t2 : lo <= s.t2;
   bool n3 = s.buy ? hi >= s.t3 : lo <= s.t3;
   if(slHit && !s.h1 && !n1) { s.st = -1; return; }
   if(n1) s.h1 = true;
   if(n2) s.h2 = true;
   if(n3) { s.h3 = true; s.st = 3; }
  }

// pivot highs / lows merged into price levels
void AnalyseSR(const int c)
  {
   g_nsr = 0;
   ArrayResize(g_srP, 0); ArrayResize(g_srB, 0); ArrayResize(g_srT, 0);
   if(!InpShowSR) return;
   int L = InpSrLen;
   for(int i = MathMax(L, c - InpSrHist - L); i <= c - L; i++)
     {
      bool ph = true, pl = true;
      for(int j = 1; j <= L; j++)
        {
         if(g_r[i - j].high >= g_r[i].high || g_r[i + j].high > g_r[i].high) ph = false;
         if(g_r[i - j].low <= g_r[i].low || g_r[i + j].low < g_r[i].low) pl = false;
         if(!ph && !pl) break;
        }
      for(int k = 0; k < 2; k++)
        {
         if(k == 0 && !ph) continue;
         if(k == 1 && !pl) continue;
         double pr = (k == 0) ? g_r[i].high : g_r[i].low;
         double tol = InpSrTol * g_atr[i + L];
         int hit = -1;
         for(int q = 0; q < g_nsr; q++)
            if(MathAbs(g_srP[q] - pr) <= tol) { hit = q; break; }
         if(hit >= 0)
           {
            g_srP[hit] = (g_srP[hit] * g_srT[hit] + pr) / (g_srT[hit] + 1);
            g_srT[hit]++;
            g_srB[hit] = i;
           }
         else
           {
            ArrayResize(g_srP, g_nsr + 1); ArrayResize(g_srB, g_nsr + 1); ArrayResize(g_srT, g_nsr + 1);
            g_srP[g_nsr] = pr; g_srB[g_nsr] = i; g_srT[g_nsr] = 1;
            g_nsr++;
           }
        }
     }
  }

void AnalyseExtra(const int c, const int L)
  {
   // BOS / CHoCH and order blocks
   g_nbos = 0; g_nob = 0;
   ArrayResize(g_bosB, 0); ArrayResize(g_bosU, 0); ArrayResize(g_bosC, 0);
   ArrayResize(g_obB, 0); ArrayResize(g_obT, 0); ArrayResize(g_obL, 0); ArrayResize(g_obU, 0);
   int ih = -1, il = -1;
   for(int i = 2 * L + 1; i <= c; i++)
     {
      while(ih + 1 < g_nsh && g_shB[ih + 1] + L <= i) ih++;
      while(il + 1 < g_nsl && g_slB[il + 1] + L <= i) il++;
      if(ih < 0 || il < 0 || i < c - 700) continue;
      double sh = g_shP[ih], sw = g_slP[il];
      bool hh = (ih == 0) ? true : g_shT[ih];
      bool ll = (il == 0) ? true : !g_slT[il];
      bool up = g_r[i].close > sh && g_r[i - 1].close <= sh;
      bool dn = g_r[i].close < sw && g_r[i - 1].close >= sw;
      if(!(up || dn)) continue;
      bool isUp = up;
      bool choch = up ? !hh : !ll;
      ArrayResize(g_bosB, g_nbos + 1); ArrayResize(g_bosU, g_nbos + 1); ArrayResize(g_bosC, g_nbos + 1);
      g_bosB[g_nbos] = i; g_bosU[g_nbos] = isUp; g_bosC[g_nbos] = choch;
      g_nbos++;
      for(int k = 1; k <= InpObLook && i - k >= 0; k++)
        {
         int j = i - k;
         bool cand = isUp ? g_r[j].close < g_r[j].open : g_r[j].close > g_r[j].open;
         if(!cand) continue;
         ArrayResize(g_obB, g_nob + 1); ArrayResize(g_obT, g_nob + 1); ArrayResize(g_obL, g_nob + 1); ArrayResize(g_obU, g_nob + 1);
         g_obB[g_nob] = j; g_obT[g_nob] = g_r[j].high; g_obL[g_nob] = g_r[j].low; g_obU[g_nob] = isUp;
         g_nob++;
         break;
        }
     }
   // star boxes and range signal boxes
   g_nst = 0; g_nrg = 0;
   ArrayResize(g_stB, 0); ArrayResize(g_stT, 0); ArrayResize(g_stL, 0); ArrayResize(g_stU, 0); ArrayResize(g_stA, 0);
   ArrayResize(g_rgB, 0); ArrayResize(g_rgH, 0); ArrayResize(g_rgL, 0); ArrayResize(g_rgT, 0); ArrayResize(g_rgU, 0);
   int lastRg = -100;
   for(int i = MathMax(InpAccLen + 3, c - 500); i <= c; i++)
     {
      int pm = PatMask(i);
      if(pm == 0) continue;
      if((pm & (P_MOS | P_EVS)) != 0)
        {
         bool bu = (pm & P_MOS) != 0;
         double top = MathMax(g_r[i].high, MathMax(g_r[i - 1].high, g_r[i - 2].high));
         double bot = MathMin(g_r[i].low, MathMin(g_r[i - 1].low, g_r[i - 2].low));
         bool alive = true;
         for(int j = i + 1; j <= c && alive; j++)
            if(bu ? g_r[j].close < bot : g_r[j].close > top) alive = false;
         ArrayResize(g_stB, g_nst + 1); ArrayResize(g_stT, g_nst + 1); ArrayResize(g_stL, g_nst + 1); ArrayResize(g_stU, g_nst + 1); ArrayResize(g_stA, g_nst + 1);
         g_stB[g_nst] = i - 2; g_stT[g_nst] = top; g_stL[g_nst] = bot; g_stU[g_nst] = bu; g_stA[g_nst] = alive;
         g_nst++;
        }
      if((pm & (P_SPR | P_SOS | P_UTD | P_SOW)) != 0 && i - lastRg >= 5)
        {
         lastRg = i;
         double hiR, loR;
         if(!RangeAt(i, hiR, loR)) continue;
         ArrayResize(g_rgB, g_nrg + 1); ArrayResize(g_rgH, g_nrg + 1); ArrayResize(g_rgL, g_nrg + 1); ArrayResize(g_rgT, g_nrg + 1); ArrayResize(g_rgU, g_nrg + 1);
         g_rgB[g_nrg] = MathMax(0, i - InpAccLen); g_rgH[g_nrg] = hiR; g_rgL[g_nrg] = loR;
         g_rgU[g_nrg] = (pm & (P_SPR | P_SOS)) != 0;
         g_rgT[g_nrg] = (pm & P_SPR) != 0 ? "SPR" : (pm & P_SOS) != 0 ? "SOS" : (pm & P_UTD) != 0 ? "UTD" : "SOW";
         g_nrg++;
        }
     }
   // active range (forming bar)
   g_inRange = RangeAt(g_n - 1, g_hiR, g_loR);
   AnalyseSR(c);
  }

double Clamp(const double v, const double lo, const double hi) { return MathMax(lo, MathMin(hi, v)); }
double Sgn(const double v) { return v > 0 ? 1.0 : (v < 0 ? -1.0 : 0.0); }

void Direction()
  {
   int c = g_n - 2;
   if(c < 30) return;
   double a = g_atr[c];
   // RSI 14 (Wilder)
   double ag = 0, al = 0;
   for(int i = 1; i <= 14; i++)
     {
      double d = g_r[i].close - g_r[i - 1].close;
      if(d > 0) ag += d; else al -= d;
     }
   ag /= 14; al /= 14;
   for(int i = 15; i <= c; i++)
     {
      double d = g_r[i].close - g_r[i - 1].close;
      ag = (ag * 13 + (d > 0 ? d : 0)) / 14;
      al = (al * 13 + (d < 0 ? -d : 0)) / 14;
     }
   g_rsi = al == 0 ? 100.0 : 100.0 - 100.0 / (1.0 + ag / al);
   double hf = 0, hs = 0, hc = iClose(_Symbol, InpDirTf, 0);
   double b[1];
   if(g_hF != INVALID_HANDLE && CopyBuffer(g_hF, 0, 0, 1, b) == 1) hf = b[0];
   if(g_hS != INVALID_HANDLE && CopyBuffer(g_hS, 0, 0, 1, b) == 1) hs = b[0];
   bool hOk = hf > 0 && hs > 0;
   double c1 = ((g_ef[c] > g_es[c] ? 1.0 : -1.0) + (g_r[c].close > g_ef[c] ? 1.0 : -1.0)) / 2.0;
   double c2 = a > 0 ? Clamp((g_ef[c] - g_ef[c - 5]) / (a * 0.5), -1.0, 1.0) : 0.0;
   double c3 = !hOk ? 0.0 : ((hf > hs && hc > hf) ? 1.0 : ((hf < hs && hc < hf) ? -1.0 : 0.0));
   bool lastHH = g_nsh > 0 && (g_nsh == 1 || g_shT[g_nsh - 1]);
   bool lastHL = g_nsl > 0 && g_nsl > 1 && g_slT[g_nsl - 1];
   bool lastLH = g_nsh > 1 && !g_shT[g_nsh - 1];
   bool lastLL = g_nsl > 0 && (g_nsl == 1 || !g_slT[g_nsl - 1]);
   double c4 = (lastHH && lastHL) ? 1.0 : ((lastLH && lastLL) ? -1.0 : 0.0);
   double c5 = Clamp((g_rsi - 50.0) / 20.0, -1.0, 1.0);
   double c6 = (g_r[c].close > g_r[c].open ? 1.0 : -1.0) * (g_va[c] > 0 ? Clamp((double)g_r[c].tick_volume / g_va[c] - 1.0, 0.0, 1.0) : 0.0);
   g_cc[1] = c1; g_cc[2] = c2; g_cc[3] = c3; g_cc[4] = c4; g_cc[5] = c5; g_cc[6] = c6;
   g_bias = Clamp((25.0 * c1 + 15.0 * c2 + 20.0 * c3 + 15.0 * c4 + 10.0 * c5 + 5.0 * c6) / 0.9, -100.0, 100.0);
   g_agree = 0;
   if(g_bias != 0)
     {
      double sg = g_bias > 0 ? 1.0 : -1.0;
      for(int k = 1; k <= 6; k++) if(Sgn(g_cc[k]) == sg) g_agree++;
     }
   g_biasTxt = g_bias >= InpDirStrong ? "STRONG BULLISH" : g_bias >= InpDirWeak ? "BULLISH" : g_bias <= -InpDirStrong ? "STRONG BEARISH" : g_bias <= -InpDirWeak ? "BEARISH" : (g_inRange ? "RANGING" : "NEUTRAL");
  }

// per-bar copies of the TradingView market direction score, structure state and BOS, so historical signals can be gated
double g_bi[], g_c4s[];
bool   g_bUp[], g_bDn[];
void BuildBias(const int c)
  {
   ArrayResize(g_bi, g_n);  ArrayInitialize(g_bi, 0.0);
   ArrayResize(g_c4s, g_n); ArrayInitialize(g_c4s, 0.0);
   ArrayResize(g_bUp, g_n); ArrayInitialize(g_bUp, false);
   ArrayResize(g_bDn, g_n); ArrayInitialize(g_bDn, false);
   int L = InpSwLen;
   // higher-timeframe EMAs by shift (0 = forming bar); the completed HTF bar before each chart bar is used (no look-ahead)
   double hf[], hs[], hcl[];
   int nh = 0;
   if(g_hF != INVALID_HANDLE && g_hS != INVALID_HANDLE)
     {
      int hmax = iBarShift(_Symbol, InpDirTf, g_r[0].time, false) + 3;
      ArraySetAsSeries(hf, true); ArraySetAsSeries(hs, true); ArraySetAsSeries(hcl, true);
      int n1 = CopyBuffer(g_hF, 0, 0, hmax, hf);
      int n2 = CopyBuffer(g_hS, 0, 0, hmax, hs);
      int n3 = CopyClose(_Symbol, InpDirTf, 0, hmax, hcl);
      nh = MathMin(n1, MathMin(n2, n3));
     }
   int ih = -1, il = -1;
   for(int i = 30; i <= c; i++)
     {
      while(ih + 1 < g_nsh && g_shB[ih + 1] + L <= i) ih++;
      while(il + 1 < g_nsl && g_slB[il + 1] + L <= i) il++;
      double a = g_atr[i];
      // structure state and BOS at bar i (swings known at i)
      double c4 = 0;
      if(ih >= 0 && il >= 0)
        {
         int nS = ih + 1, nL = il + 1;
         bool hh = nS > 0 && (nS == 1 || g_shT[ih]);
         bool hl = nL > 1 && g_slT[il];
         bool lh = nS > 1 && !g_shT[ih];
         bool ll = nL > 0 && (nL == 1 || !g_slT[il]);
         c4 = (hh && hl) ? 1.0 : ((lh && ll) ? -1.0 : 0.0);
         g_bUp[i] = g_r[i].close > g_shP[ih] && g_r[i - 1].close <= g_shP[ih];
         g_bDn[i] = g_r[i].close < g_slP[il] && g_r[i - 1].close >= g_slP[il];
        }
      g_c4s[i] = c4;
      double c1 = ((g_ef[i] > g_es[i] ? 1.0 : -1.0) + (g_r[i].close > g_ef[i] ? 1.0 : -1.0)) / 2.0;
      double c2 = a > 0 ? Clamp((g_ef[i] - g_ef[i - 5]) / (a * 0.5), -1.0, 1.0) : 0.0;
      double c3 = 0.0;
      if(nh > 0)
        {
         int hi = iBarShift(_Symbol, InpDirTf, g_r[i].time, false) + 1;
         if(hi >= 0 && hi < nh)
            c3 = (hf[hi] > hs[hi] && hcl[hi] > hf[hi]) ? 1.0 : ((hf[hi] < hs[hi] && hcl[hi] < hf[hi]) ? -1.0 : 0.0);
        }
      double c5 = Clamp((g_rs[i] - 50.0) / 20.0, -1.0, 1.0);
      double c6 = (g_r[i].close > g_r[i].open ? 1.0 : -1.0) * (g_va[i] > 0 ? Clamp((double)g_r[i].tick_volume / g_va[i] - 1.0, 0.0, 1.0) : 0.0);
      g_bi[i] = Clamp((25.0 * c1 + 15.0 * c2 + 20.0 * c3 + 15.0 * c4 + 10.0 * c5 + 5.0 * c6) / 0.9, -100.0, 100.0);
     }
  }

void Analyse()
  {
   g_n = CopyRates(_Symbol, _Period, 0, InpBars, g_r);
   if(g_n < 300) return;
   ArraySetAsSeries(g_r, false);
   bool m1 = UseM1();
   int fastLen = m1 ? InpEmaFastM1 : InpEmaFastO;
   int slowLen = m1 ? InpEmaSlowM1 : InpEmaSlowO;
   int gap = m1 ? InpMinGapM1 : InpMinGapO;
   double volMult = m1 ? InpVolM1 : 1.15;
   double spr = m1 ? InpSpreadBuf : 0.0;
   EmaSeries(fastLen, g_ef);
   EmaSeries(slowLen, g_es);
   EmaSeries(InpHtfLen, g_eh);
   EmaSeries(InpCmpFast, g_c1);
   EmaSeries(InpCmpSlow, g_c2);
   AtrSeries(InpAtrLen);
   VolAvgSeries();
   RsiSeries(14);
   int c = g_n - 2;                       // last closed bar
   int start = MathMax(MathMax(slowLen, InpHtfLen), 30);
   if(start > c - 5) start = 30;
   // swings (closed bars only)
   g_nsh = 0; g_nsl = 0;
   ArrayResize(g_shP, 0); ArrayResize(g_shB, 0); ArrayResize(g_shT, 0);
   ArrayResize(g_slP, 0); ArrayResize(g_slB, 0); ArrayResize(g_slT, 0);
   int L = InpSwLen;
   for(int p = L; p <= c - L; p++)
     {
      bool isH = true, isL = true;
      for(int k = 1; k <= L; k++)
        {
         if(g_r[p - k].high >= g_r[p].high || g_r[p + k].high > g_r[p].high) isH = false;
         if(g_r[p - k].low <= g_r[p].low || g_r[p + k].low < g_r[p].low) isL = false;
         if(!isH && !isL) break;
        }
      if(isH)
        {
         ArrayResize(g_shP, g_nsh + 1); ArrayResize(g_shB, g_nsh + 1); ArrayResize(g_shT, g_nsh + 1);
         g_shP[g_nsh] = g_r[p].high; g_shB[g_nsh] = p;
         g_shT[g_nsh] = (g_nsh > 0 && g_r[p].high > g_shP[g_nsh - 1]);
         g_nsh++;
        }
      if(isL)
        {
         ArrayResize(g_slP, g_nsl + 1); ArrayResize(g_slB, g_nsl + 1); ArrayResize(g_slT, g_nsl + 1);
         g_slP[g_nsl] = g_r[p].low; g_slB[g_nsl] = p;
         g_slT[g_nsl] = (g_nsl > 0 && g_r[p].low > g_slP[g_nsl - 1]);
         g_nsl++;
        }
     }
   BuildBias(c);
   g_na = 0;
   ArrayResize(g_all, 0);
   int lastB = -100000;
   for(int i = start; i <= c; i++)
     {
      double o = g_r[i].open, h = g_r[i].high, l = g_r[i].low, cl = g_r[i].close, a = g_atr[i];
      if(a <= 0) continue;
      bool can = (i - lastB) >= gap;
      bool bodyOk = !m1 || MathAbs(cl - o) >= InpBodyM1 * a;
      bool inSess = true;
      if(InpUseSess)
        {
         MqlDateTime dt;
         TimeToStruct(g_r[i].time, dt);
         inSess = dt.hour >= InpSessStartH && dt.hour < InpSessEndH;
        }
      bool volOk = (double)g_r[i].tick_volume > g_va[i] * volMult;
      bool bull = g_ef[i] > g_es[i] && cl > g_ef[i] && volOk && cl > o;
      bool bear = g_ef[i] < g_es[i] && cl < g_ef[i] && volOk && cl < o;
      bool extL = !m1 || cl - g_ef[i] <= InpMaxExtM1 * a;
      bool extS = !m1 || g_ef[i] - cl <= InpMaxExtM1 * a;
      bool htfL = !m1 || !InpNeedHtf || cl > g_eh[i];
      bool htfS = !m1 || !InpNeedHtf || cl < g_eh[i];
      int pm = PatMask(i);
      double rg = h - l;
      double locB = rg > 0 ? (cl - l) / rg : 0.0;
      double locS = rg > 0 ? (h - cl) / rg : 0.0;
      bool clB = !InpNeedClose || locB >= InpCloseLoc;
      bool clS = !InpNeedClose || locS >= InpCloseLoc;
      bool cdlB = (pm & (P_BEN | P_HAM | P_MOS)) != 0;
      bool cdlS = (pm & (P_BRE | P_SHS | P_EVS)) != 0;
      bool rgB = InpRangeBoost && (pm & (P_SPR | P_SOS)) != 0;
      bool rgS = InpRangeBoost && (pm & (P_UTD | P_SOW)) != 0;
      bool sprB = (pm & P_SPR) != 0, sosB = (pm & P_SOS) != 0, utdS = (pm & P_UTD) != 0, sowS = (pm & P_SOW) != 0;
      bool sL = bull && can && bodyOk && inSess && extL && htfL && clB && (!InpNeedCdl || cdlB || rgB);
      bool sS = bear && can && bodyOk && inSess && extS && htfS && clS && (!InpNeedCdl || cdlS || rgS);
      bool roL = InpRangeOn && can && bodyOk && inSess && rgB && clB && (!InpNeedCdl || cdlB || sprB || sosB) && (g_ef[i] >= g_es[i] || sosB);
      bool roS = InpRangeOn && can && bodyOk && inSess && rgS && clS && (!InpNeedCdl || cdlS || utdS || sowS) && (g_ef[i] <= g_es[i] || sowS);
      sL = sL || roL;
      sS = sS || roS;
      bool isPb = false;
      if(InpBestOn)
        {
         double bi = g_bi[i];
         // optional pullback entries with the trend (off by default)
         if(InpPullback && !(sL || sS) && (i - lastB) >= MathMax(3, gap / 2) && i >= InpPbBars + 1)
           {
            double tLo = 1e18, tHi = 0;
            for(int z = 0; z < InpPbBars; z++) { tLo = MathMin(tLo, g_r[i - z].low); tHi = MathMax(tHi, g_r[i - z].high); }
            bool volP = g_va[i] <= 0 || (double)g_r[i].tick_volume >= g_va[i] * InpPbVolMin;
            bool pbB = g_ef[i] > g_es[i] && cl > g_ef[i] && cl > o && tLo <= g_ef[i] + InpPbTol * a && bi >= InpPbBiasMin && clB && bodyOk && inSess && extL && htfL && volP && (cdlB || rgB);
            bool pbS = g_ef[i] < g_es[i] && cl < g_ef[i] && cl < o && tHi >= g_ef[i] - InpPbTol * a && bi <= -InpPbBiasMin && clS && bodyOk && inSess && extS && htfS && volP && (cdlS || rgS);
            if(pbB) { sL = true; isPb = true; }
            else if(pbS) { sS = true; isPb = true; }
           }
         bool dirOkL = !InpDirGate || bi > -InpDirGateMin;
         bool dirOkS = !InpDirGate || bi < InpDirGateMin;
         if(InpSameDir) { dirOkL = bi > 0; dirOkS = bi < 0; }
         bool stOkL = !InpStructGate || g_c4s[i] >= 0 || g_bUp[i];
         bool stOkS = !InpStructGate || g_c4s[i] <= 0 || g_bDn[i];
         bool emaOkL = !InpEmaAlign || (g_c1[i] > g_c2[i] && g_ef[i] > g_es[i]);
         bool emaOkS = !InpEmaAlign || (g_c1[i] < g_c2[i] && g_ef[i] < g_es[i]);
         bool cfL = true, cfS = true;
         if(InpConfirmBars >= 2 && i >= 4)
           {
            cfL = cl > g_r[i - 1].close;
            cfS = cl < g_r[i - 1].close;
            if(InpConfirmBars >= 3) { cfL = cfL && g_r[i - 1].close > g_r[i - 2].close; cfS = cfS && g_r[i - 1].close < g_r[i - 2].close; }
            if(InpConfirmBars >= 4) { cfL = cfL && g_r[i - 2].close > g_r[i - 3].close; cfS = cfS && g_r[i - 2].close < g_r[i - 3].close; }
           }
         sL = sL && dirOkL && stOkL && emaOkL && cfL;
         sS = sS && dirOkS && stOkS && emaOkS && cfS;
        }
      if(sL && sS) sS = false;
      if(!(sL || sS)) continue;
      // signal quality 0-10: every check that agrees with the direction adds one point
      bool   qb = sL;
      double qSlope = (i >= 5 && a > 0) ? (g_ef[i] - g_ef[i - 5]) / (a * 0.5) : 0.0;
      int    qv[10];
      qv[0] = (qb ? g_ef[i] > g_es[i] : g_ef[i] < g_es[i]) ? 1 : 0;                      // fast EMA above / below slow EMA
      qv[1] = (qb ? cl > g_ef[i] : cl < g_ef[i]) ? 1 : 0;                                // price on the right side of the fast EMA
      qv[2] = (qb ? cl > g_eh[i] : cl < g_eh[i]) ? 1 : 0;                                // higher-trend EMA agrees
      qv[3] = (qb ? qSlope >= 1.0 : qSlope <= -1.0) ? 1 : 0;                             // fast EMA slope at least 0.5 ATR in 5 bars
      qv[4] = volOk ? 1 : 0;                                                             // volume above the average
      qv[5] = ((double)g_r[i].tick_volume >= 2.0 * g_va[i]) ? 1 : 0;                    // very high volume (2x average)
      qv[6] = ((qb ? locB : locS) >= 0.75) ? 1 : 0;                                      // closed in the top / bottom quarter
      qv[7] = (MathAbs(cl - o) >= 0.6 * a) ? 1 : 0;                                      // big candle body
      qv[8] = (qb ? (cdlB || rgB) : (cdlS || rgS)) ? 1 : 0;                              // candle or range pattern
      qv[9] = (qb ? (g_rs[i] >= 50.0 && g_rs[i] <= 72.0) : (g_rs[i] <= 50.0 && g_rs[i] >= 28.0)) ? 1 : 0;   // RSI agrees, not overbought / oversold
      int q = 0;
      for(int z = 0; z < 10; z++) q += qv[z];
      string qd = "EMA" + (qv[0] == 1 ? "+" : "-") + " Px" + (qv[1] == 1 ? "+" : "-") + " HTF" + (qv[2] == 1 ? "+" : "-")
                + " Slope" + (qv[3] == 1 ? "+" : "-") + " Vol" + (qv[4] == 1 ? "+" : "-") + " Vol2x" + (qv[5] == 1 ? "+" : "-")
                + " Close" + (qv[6] == 1 ? "+" : "-") + " Body" + (qv[7] == 1 ? "+" : "-") + " Pat" + (qv[8] == 1 ? "+" : "-")
                + " RSI" + (qv[9] == 1 ? "+" : "-");
      if(InpMinQ > 0 && q < InpMinQ) continue;
      lastB = i;
      Sig s;
      s.bar = i;
      s.t = g_r[i].time;
      s.buy = sL;
      s.e = cl;
      double sl = sL ? (sprB ? l - a * 0.15 : l - a * 0.3) - spr : (utdS ? h + a * 0.15 : h + a * 0.3) + spr;
      double r = MathMax(MathAbs(cl - sl), a * (m1 ? InpMinRiskM1 : 0.5));
      r = MathMax(r, 3.0 * spr / InpTp1R);
      s.sl = sL ? cl - r : cl + r;
      s.t1 = sL ? cl + r * InpTp1R : cl - r * InpTp1R;
      s.t2 = sL ? cl + r * InpTp2R : cl - r * InpTp2R;
      s.t3 = sL ? cl + r * InpTp3R : cl - r * InpTp3R;
      s.h1 = false; s.h2 = false; s.h3 = false; s.st = 0;
      s.q = q; s.qd = qd;
      s.tag = (isPb ? "PBK" : (sL ? TagL(pm) : TagS(pm))) + " CL " + IntegerToString((int)MathRound((sL ? locB : locS) * 100)) + "%";
      ArrayResize(g_all, g_na + 1);
      g_all[g_na++] = s;
     }
   // track targets bar by bar for the last 8 signals
   int from = MathMax(0, g_na - 8);
   g_ns = g_na - from;
   ArrayResize(g_sig, g_ns);
   for(int k = 0; k < g_ns; k++)
     {
      g_sig[k] = g_all[from + k];
      for(int j = g_sig[k].bar + 1; j <= c; j++)
         TrackBar(g_sig[k], g_r[j].high, g_r[j].low);
     }
   // fair value gaps
   g_nfv = 0;
   ArrayResize(g_fvT, 0); ArrayResize(g_fvB, 0); ArrayResize(g_fvX, 0); ArrayResize(g_fvU, 0); ArrayResize(g_fvL, 0);
   for(int i = MathMax(2, c - 600); i <= c; i++)
     {
      double a = g_atr[i];
      double sz = InpFvgMin * a;
      bool bu = g_r[i].low > g_r[i - 2].high && g_r[i - 1].close > g_r[i - 1].open && g_r[i].low - g_r[i - 2].high >= sz;
      bool be = g_r[i].high < g_r[i - 2].low && g_r[i - 1].close < g_r[i - 1].open && g_r[i - 2].low - g_r[i].high >= sz;
      if(!(bu || be)) continue;
      double top = bu ? g_r[i].low : g_r[i - 2].low;
      double bot = bu ? g_r[i - 2].high : g_r[i].high;
      bool live = true;
      for(int j = i + 1; j <= c && live; j++)
        {
         if(bu && g_r[j].close < bot) live = false;
         if(be && g_r[j].close > top) live = false;
        }
      ArrayResize(g_fvT, g_nfv + 1); ArrayResize(g_fvB, g_nfv + 1); ArrayResize(g_fvX, g_nfv + 1);
      ArrayResize(g_fvU, g_nfv + 1); ArrayResize(g_fvL, g_nfv + 1);
      g_fvT[g_nfv] = top; g_fvB[g_nfv] = bot; g_fvX[g_nfv] = i - 2; g_fvU[g_nfv] = bu; g_fvL[g_nfv] = live;
      g_nfv++;
     }
   AnalyseExtra(c, L);
  }

//--- notifications -----------------------------------------------------
string SideTxt(const Sig &s) { return s.buy ? "BUY" : "SELL"; }
string QGrade(const int q) { return q >= 8 ? "A+" : (q >= 6 ? "A" : (q >= 4 ? "B" : "C")); }
// "1.20  (0.80 ATR) STRONG" for a body of b with ATR a
string BodyStr(const double b, const double a)
  {
   string sz = a <= 0 ? "" : (b >= 0.8 * a ? " STRONG" : (b >= 0.5 * a ? " medium" : (b >= 0.32 * a ? " small" : " tiny")));
   return DoubleToString(b, 2) + (a > 0 ? "  (" + DoubleToString(b / a, 2) + " ATR)" + sz : "");
  }
void SendSignalMsg(const Sig &s)
  {
   string tf = StringSubstr(EnumToString((ENUM_TIMEFRAMES)_Period), 7);
   string plain = "STRONG " + SideTxt(s) + " " + _Symbol + " " + tf + "\nEntry: " + Fmt(s.e) + "\nSL: " + Fmt(s.sl) + "\nTP1: " + Fmt(s.t1) + "\nTP2: " + Fmt(s.t2) + "\nTP3: " + Fmt(s.t3) + "\nQuality: " + IntegerToString(s.q) + "/10 (" + QGrade(s.q) + ")" + "\nPattern: " + s.tag + "\nMarket: " + g_biasTxt + " " + IntegerToString((int)MathRound(g_bias));
   string html = "<b>" + (s.buy ? "STRONG BUY " : "STRONG SELL ") + HtmlEsc(_Symbol) + "</b>  " + HtmlEsc(tf)
          + "\n<b>Entry</b> <code>" + Fmt(s.e) + "</code>"
          + "\n<b>SL</b> <code>" + Fmt(s.sl) + "</code>"
          + "\n<b>TP1</b> <code>" + Fmt(s.t1) + "</code>"
          + "\n<b>TP2</b> <code>" + Fmt(s.t2) + "</code>"
          + "\n<b>TP3</b> <code>" + Fmt(s.t3) + "</code>"
          + "\n<b>Quality</b> <code>" + IntegerToString(s.q) + "/10 " + QGrade(s.q) + "</code>  " + HtmlEsc(s.qd)
          + "\n<b>Pattern</b> <code>" + HtmlEsc(s.tag) + "</code>"
          + "\n<b>Market</b> " + HtmlEsc(g_biasTxt) + " <code>" + (g_bias >= 0 ? "+" : "") + IntegerToString((int)MathRound(g_bias)) + "</code>";
   Notify(plain, html);
  }
void SendHitMsg(const Sig &s, const string what, const double lvl)
  {
   string tf = StringSubstr(EnumToString((ENUM_TIMEFRAMES)_Period), 7);
   string plain = what + " " + _Symbol + " " + tf + " (" + SideTxt(s) + " from " + Fmt(s.e) + ") at " + Fmt(lvl);
   string html = "<b>" + HtmlEsc(what) + "</b> " + HtmlEsc(_Symbol) + " " + HtmlEsc(tf) + " (" + SideTxt(s) + " from <code>" + Fmt(s.e) + "</code>) at <code>" + Fmt(lvl) + "</code>";
   Notify(plain, html);
  }
// compare the signal state with what was already sent and send what is new
void CheckEvents(Sig &s, const bool silent)
  {
   int ix = SentIdx(s.t);
   int m = g_sent[ix].mask;
   int now = 1 | (s.h1 ? 2 : 0) | (s.h2 ? 4 : 0) | (s.h3 ? 8 : 0) | (s.st == -1 ? 16 : 0);
   int add = now & ~m;
   if(add == 0) return;
   g_sent[ix].mask = m | now;
   if(silent) return;
   if((add & 1) != 0) SendSignalMsg(s);
   if(InpTgTargets || InpPopup)
     {
      if((add & 2) != 0) SendHitMsg(s, "TP1 hit", s.t1);
      if((add & 4) != 0) SendHitMsg(s, "TP2 hit", s.t2);
      if((add & 8) != 0) SendHitMsg(s, "TP3 hit", s.t3);
      if((add & 16) != 0) SendHitMsg(s, "Stop loss hit", s.sl);
     }
  }

//--- drawing -------------------------------------------------------------
void Declutter(double &p[], const int n, const double gap, double &d[])
  {
   ArrayResize(d, n);
   int ord[];
   ArrayResize(ord, n);
   for(int i = 0; i < n; i++) { d[i] = p[i]; ord[i] = i; }
   for(int a = 0; a < n - 1; a++)           // sort indices ascending by price
      for(int b = a + 1; b < n; b++)
         if(p[ord[b]] < p[ord[a]]) { int tmp = ord[a]; ord[a] = ord[b]; ord[b] = tmp; }
   for(int k = 1; k < n; k++)
     {
      double lo = d[ord[k - 1]] + gap;
      if(d[ord[k]] < lo) d[ord[k]] = lo;
     }
  }

void DrawSignals()
  {
   DelAll(PFX + "S_");
   // arrows on every signal found in the loaded bars (last 60)
   int a0 = MathMax(0, g_na - 60);
   for(int i = a0; i < g_na; i++)
      Arrow("S_A" + IntegerToString(i), g_all[i].t, g_all[i].buy ? g_r[g_all[i].bar].low : g_r[g_all[i].bar].high, g_all[i].buy, g_all[i].buy ? clrLime : clrRed);
   // older signals: short lines + one compact text each
   for(int k = 0; k < g_ns - 1; k++)
     {
      Sig s = g_sig[k];
      string id = "S_O" + IntegerToString(k) + "_";
      datetime te = s.t + (datetime)((long)InpLineLen * PeriodSeconds());
      Tline(id + "E", s.t, s.e, te, s.e, clrDodgerBlue, 1, STYLE_SOLID, false);
      Tline(id + "S", s.t, s.sl, te, s.sl, clrRed, 1, STYLE_SOLID, false);
      Tline(id + "1", s.t, s.t1, te, s.t1, clrLime, 1, STYLE_SOLID, false);
      Tline(id + "2", s.t, s.t2, te, s.t2, clrGreen, 1, STYLE_SOLID, false);
      Tline(id + "3", s.t, s.t3, te, s.t3, clrTeal, 1, STYLE_SOLID, false);
      string tx = (s.buy ? "BUY " : "SELL ") + Fmt(s.e) + " Q" + IntegerToString(s.q) + (s.st == -1 ? "  X SL" : "") + (s.h1 ? "  v TP1" : "") + (s.h2 ? " v TP2" : "") + (s.h3 ? " v TP3" : "");
      Txt(id + "T", s.t, s.buy ? s.sl : s.sl, tx, s.buy ? clrLimeGreen : clrTomato, 8, s.buy ? ANCHOR_LEFT_UPPER : ANCHOR_LEFT_LOWER, "Arial");
     }
  }

void DrawLive()
  {
   DelAll(PFX + "L_");
   if(g_ns == 0) return;
   Sig s = g_sig[g_ns - 1];
   double sn = InpTrailSl ? (s.h2 ? s.t1 : (s.h1 ? s.e : s.sl)) : s.sl;
   datetime x1 = s.t + (datetime)((long)InpBoxLen * PeriodSeconds());
   datetime xl = x1;
   if(InpShowBoxes)
     {
      Rect("L_BSL", s.t, s.buy ? s.e : sn, x1, s.buy ? sn : s.e, clrRed, C'255,214,220', true, true);
      Rect("L_B1", s.t, s.buy ? s.t1 : s.e, x1, s.buy ? s.e : s.t1, clrLime, s.h1 ? C'160,235,185' : C'214,246,224', true, true);
      Rect("L_B2", s.t, s.buy ? s.t2 : s.t1, x1, s.buy ? s.t1 : s.t2, clrGreen, s.h2 ? C'150,225,170' : C'210,240,218', true, true);
      Rect("L_B3", s.t, s.buy ? s.t3 : s.t2, x1, s.buy ? s.t2 : s.t3, clrTeal, s.h3 ? C'150,230,215' : C'210,243,238', true, true);
     }
   bool stp = s.st == -1;
   Tline("L_E", s.t, s.e, x1, s.e, C'45,140,255', 3, STYLE_SOLID, false);
   Tline("L_S", s.t, s.sl, x1, s.sl, stp ? clrMaroon : C'255,59,92', 3, STYLE_SOLID, false);
   Tline("L_1", s.t, s.t1, x1, s.t1, C'0,230,118', 2, STYLE_SOLID, false);
   Tline("L_2", s.t, s.t2, x1, s.t2, C'0,200,83', 2, STYLE_SOLID, false);
   Tline("L_3", s.t, s.t3, x1, s.t3, C'29,233,182', 2, STYLE_SOLID, false);
   if(sn != s.sl) Tline("L_S0", s.t, sn, x1, sn, C'255,150,165', 1, STYLE_DOT, false);
   double p[5], d[];
   p[0] = s.e; p[1] = s.sl; p[2] = s.t1; p[3] = s.t2; p[4] = s.t3;
   double atr = g_atr[g_n - 2];
   Declutter(p, 5, InpLblSep * atr, d);
   string slTxt = stp ? "X SL " + Fmt(s.sl) : (sn != s.sl ? "SL " + Fmt(s.sl) + (s.h2 ? "  > TP1" : "  > BE") : "SL " + Fmt(s.sl));
   Txt("L_TE", xl, d[0], "E " + Fmt(s.e), C'45,140,255', 9, ANCHOR_LEFT);
   Txt("L_TS", xl, d[1], slTxt, stp ? clrMaroon : C'255,59,92', 9, ANCHOR_LEFT);
   Txt("L_T1", xl, d[2], (s.h1 ? "v TP1 " : "TP1 ") + Fmt(s.t1), C'0,170,90', 9, ANCHOR_LEFT);
   Txt("L_T2", xl, d[3], (s.h2 ? "v TP2 " : "TP2 ") + Fmt(s.t2), C'0,150,70', 9, ANCHOR_LEFT);
   Txt("L_T3", xl, d[4], (s.h3 ? "v TP3 " : "TP3 ") + Fmt(s.t3), C'0,160,140', 9, ANCHOR_LEFT);
   string hd = (s.buy ? "STRONG BUY" : "STRONG SELL") + "  Q" + IntegerToString(s.q) + "/10";
   double ya = g_atr[s.bar];
   string htx = hd + " " + Fmt(s.e);
   double pxW = (double)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS);
   double pxH = (double)ChartGetInteger(0, CHART_HEIGHT_IN_PIXELS);
   double bars = (double)ChartGetInteger(0, CHART_WIDTH_IN_BARS);
   double prng = ChartGetDouble(0, CHART_PRICE_MAX) - ChartGetDouble(0, CHART_PRICE_MIN);
   double tw = StringLen(htx) * 7.0 + 12.0;                 // text width in pixels
   long   nb = (long)MathCeil(tw / MathMax(pxW, 1.0) * bars);
   double hh = prng / MathMax(pxH, 1.0) * 20.0;             // box height 20 pixels
   double yb = s.buy ? g_r[s.bar].low - 0.15 * ya : g_r[s.bar].high + 0.15 * ya;
   double yc = s.buy ? yb - hh : yb + hh;
   datetime xe = s.t + (datetime)(nb * PeriodSeconds());
   color hc = (s.q >= InpQHi) ? (s.buy ? C'0,150,70' : C'210,40,50') : (s.buy ? C'96,172,126' : C'226,120,128');   // solid = high quality, paler = lower
   Rect("L_HDB", s.t, yb, xe, yc, hc, hc, false, true);
   Txt("L_HD", s.t, (yb + yc) / 2, htx, clrWhite, 9, ANCHOR_LEFT);
   Txt("L_HQ", s.t, s.buy ? yc - hh * 0.55 : yc + hh * 0.55, "Grade " + QGrade(s.q) + "  " + s.qd, C'80,80,80', 8, ANCHOR_LEFT, "Arial");
  }

void DrawForecast()
  {
   DelAll(PFX + "F_");
   if(!InpShowFc) return;
   int c = g_n - 2;
   int L = MathMin(InpFcLen, c);
   // ordinary least squares slope of the closes over the last L bars
   double sx = 0, sy = 0, sxy = 0, sxx = 0;
   for(int k = 0; k < L; k++)
     {
      double x = k, y = g_r[c - L + 1 + k].close;
      sx += x; sy += y; sxy += x * y; sxx += x * x;
     }
   double den = L * sxx - sx * sx;
   if(den == 0) return;
   double slope = (L * sxy - sx * sy) / den;
   double atr = g_atr[c];
   double drift = slope * InpFcDamp + (g_ef[c] > g_es[c] ? 1.0 : -1.0) * 0.03 * atr;
   if(InpFcUseBias) drift = slope * InpFcDamp + (g_bias / 100.0) * InpFcBiasW * atr;
   color fc = drift >= 0 ? C'0,200,83' : C'255,59,92';
   double px = g_r[c].close;
   datetime bx = g_r[c].time;
   int ps = PeriodSeconds();
   for(int k = 1; k <= 6; k++)
     {
      double hk = InpFcBars * k / 6.0;
      datetime xk = g_r[c].time + (datetime)((long)MathRound(hk) * ps);
      double cy = g_r[c].close + drift * hk;
      double bd = atr * MathSqrt(hk) * 0.5;
      Tline("F_C" + IntegerToString(k), bx, px, xk, cy, fc, 5, STYLE_SOLID, false);
      Tline("F_U" + IntegerToString(k), g_r[c].time, g_r[c].close, xk, cy + bd, fc, 1, STYLE_DASH, false);
      Tline("F_D" + IntegerToString(k), g_r[c].time, g_r[c].close, xk, cy - bd, fc, 1, STYLE_DASH, false);
      px = cy;
      bx = xk;
     }
   Txt("F_L", bx + (datetime)ps, px, "Forecast " + (drift >= 0 ? "UP " : "DOWN ") + Fmt(px) + "  (" + IntegerToString(InpFcBars) + " bars)", fc, 11, ANCHOR_LEFT);
  }

void DrawStructure()
  {
   DelAll(PFX + "T_");
   int c = g_n - 2;
   double atr = g_atr[c];
   datetime xr = Tf(InpLiveExt);
   datetime xl = Tf(InpLiveExt + InpStrGap);
   if(InpShowStr)
     {
      // previous swing levels
      for(int q = 1; q <= InpStrPrev; q++)
        {
         int ih = g_nsh - 1 - q;
         if(ih >= 0)
           {
            color ch = g_shT[ih] ? C'0,184,148' : C'225,112,85';
            Tline("T_PH" + IntegerToString(q), g_r[g_shB[ih]].time, g_shP[ih], xr, g_shP[ih], ch, 2, STYLE_DASH, true);
            Txt("T_PHT" + IntegerToString(q), xl, g_shP[ih], "Prev " + (g_shT[ih] ? "HH " : "LH ") + Fmt(g_shP[ih]), clrGray, 8, ANCHOR_LEFT, "Arial");
           }
         int il = g_nsl - 1 - q;
         if(il >= 0)
           {
            color cl = g_slT[il] ? C'9,132,227' : C'108,92,231';
            Tline("T_PL" + IntegerToString(q), g_r[g_slB[il]].time, g_slP[il], xr, g_slP[il], cl, 2, STYLE_DASH, true);
            Txt("T_PLT" + IntegerToString(q), xl, g_slP[il], "Prev " + (g_slT[il] ? "HL " : "LL ") + Fmt(g_slP[il]), clrGray, 8, ANCHOR_LEFT, "Arial");
           }
        }
      if(g_nsh > 0)
        {
         int i = g_nsh - 1;
         color ch = g_shT[i] ? C'0,184,148' : C'225,112,85';
         datetime t0 = g_r[g_shB[i]].time;
         if(InpStrBox) Rect("T_BH", t0, g_shP[i], xr, g_shP[i] - atr * InpStrBoxAtr, ch, g_shT[i] ? C'212,243,236' : C'248,226,219', true);
         Tline("T_H", t0, g_shP[i], xr, g_shP[i], ch, 4, STYLE_SOLID, true);
         Txt("T_HT", xl, g_shP[i], (g_shT[i] ? "HH " : "LH ") + Fmt(g_shP[i]) + (g_r[c].close > g_shP[i] ? "  broken UP" : ""), ch, 11, ANCHOR_LEFT);
        }
      if(g_nsl > 0)
        {
         int i = g_nsl - 1;
         color cl = g_slT[i] ? C'9,132,227' : C'108,92,231';
         datetime t0 = g_r[g_slB[i]].time;
         if(InpStrBox) Rect("T_BL", t0, g_slP[i] + atr * InpStrBoxAtr, xr, g_slP[i], cl, g_slT[i] ? C'208,230,248' : C'226,222,248', true);
         Tline("T_L", t0, g_slP[i], xr, g_slP[i], cl, 4, STYLE_SOLID, true);
         Txt("T_LT", xl, g_slP[i], (g_slT[i] ? "HL " : "LL ") + Fmt(g_slP[i]) + (g_r[c].close < g_slP[i] ? "  broken DOWN" : ""), cl, 11, ANCHOR_LEFT);
        }
      // labels at the swing points
      if(InpStrLbl)
        {
         int nl = MathMax(1, InpStrLblMax / 2);
         for(int k = 0; k < nl; k++)
           {
            int ih = g_nsh - 1 - k;
            if(ih >= 0) TagBox("T_SH" + IntegerToString(k), g_r[g_shB[ih]].time, g_shP[ih] + 0.1 * atr, g_shT[ih] ? "HH" : "LH", g_shT[ih] ? C'0,150,120' : C'200,90,60', clrWhite, 9, false);
            int il = g_nsl - 1 - k;
            if(il >= 0) TagBox("T_SL" + IntegerToString(k), g_r[g_slB[il]].time, g_slP[il] - 0.1 * atr, g_slT[il] ? "HL" : "LL", g_slT[il] ? C'9,110,200' : C'90,70,200', clrWhite, 9, true);
           }
        }
     }
   if(InpShowFvg)
     {
      int nb = 0, ne = 0;
      for(int j = g_nfv - 1; j >= 0; j--)
        {
         if(!g_fvL[j]) continue;
         bool bu = g_fvU[j];
         if(bu ? nb >= InpFvgKeep : ne >= InpFvgKeep) continue;
         color fc = bu ? C'47,140,255' : C'155,107,255';
         string id = "T_F" + IntegerToString(j);
         datetime t0 = g_r[g_fvX[j]].time;
         Rect(id, t0, g_fvT[j], xr, g_fvB[j], fc, bu ? C'214,232,255' : C'232,222,255', true, false, 3);
         Tline(id + "M", t0, (g_fvT[j] + g_fvB[j]) / 2, xr, (g_fvT[j] + g_fvB[j]) / 2, fc, 2, STYLE_DOT, true);
         Txt(id + "T", xr, g_fvT[j], (bu ? "FVG UP " : "FVG DOWN ") + Fmt(g_fvB[j]) + " - " + Fmt(g_fvT[j]), fc, 9, ANCHOR_RIGHT_UPPER, "Arial");
         if(bu) nb++; else ne++;
        }
     }
  }

void DrawPatterns()
  {
   DelAll(PFX + "P_");
   if(!InpShowPat) return;
   int c = g_n - 2;
   for(int i = MathMax(InpAccLen + 3, c - InpPatBars); i <= c; i++)
     {
      int m = PatMask(i);
      if(m == 0) continue;
      if(InpCdlMajor) m &= ~(P_HAM | P_SHS);
      string nb = "", ns = "";
      if((m & P_BEN) != 0) nb += "BEN ";
      if((m & P_MOS) != 0) nb += "MOS ";
      if((m & P_HAM) != 0) nb += "HAM ";
      if((m & P_SPR) != 0) nb += "SPR ";
      if((m & P_SOS) != 0) nb += "SOS ";
      if((m & P_BRE) != 0) ns += "BRE ";
      if((m & P_EVS) != 0) ns += "EVS ";
      if((m & P_SHS) != 0) ns += "SHS ";
      if((m & P_UTD) != 0) ns += "UTD ";
      if((m & P_SOW) != 0) ns += "SOW ";
      double a = g_atr[i];
      StringTrimRight(nb); StringTrimRight(ns);
      if(nb != "") TagBox("P_B" + IntegerToString(i), g_r[i].time, g_r[i].low - 0.15 * a, nb, C'0,150,120', clrWhite, 8, true);
      if(ns != "") TagBox("P_S" + IntegerToString(i), g_r[i].time, g_r[i].high + 0.15 * a, ns, C'200,70,50', clrWhite, 8, false);
     }
  }

// Sweep = the wick takes out the last confirmed swing high / low and the candle closes back inside.
// Nearby sweeps are combined: only the highest sweep high / lowest sweep low of a group keeps its icon.
void DrawSweeps()
  {
   DelAll(PFX + "W_");
   if(!InpShowSweep || g_nsh == 0 || g_nsl == 0) return;
   int c = g_n - 2;
   int a0 = MathMax(InpAccLen + 3, c - InpSweepBars);
   int ih = -1, il = -1;
   int hiBar = -1, loBar = -1;                 // kept icon bar (high side / low side)
   int hiKeep[], loKeep[];
   int nh = 0, nl = 0;
   for(int i = a0; i <= c; i++)
     {
      while(ih + 1 < g_nsh && g_shB[ih + 1] + InpSwLen <= i) ih++;
      while(il + 1 < g_nsl && g_slB[il + 1] + InpSwLen <= i) il++;
      bool sh = false, sl = false;
      if(ih >= 0 && g_r[i].high > g_shP[ih] && g_r[i].close < g_shP[ih]) sh = true;
      if(il >= 0 && g_r[i].low  < g_slP[il] && g_r[i].close > g_slP[il]) sl = true;
      if(InpSweepRange)
        {
         int m = PatMask(i);
         if((m & P_UTD) != 0) sh = true;
         if((m & P_SPR) != 0) sl = true;
        }
      if(sh)
        {
         if(hiBar >= 0 && i - hiBar <= InpSweepGap)
           {
            if(g_r[i].high > g_r[hiBar].high) { hiBar = i; hiKeep[nh - 1] = i; }
           }
         else { ArrayResize(hiKeep, nh + 1); hiKeep[nh++] = i; hiBar = i; }
        }
      if(sl)
        {
         if(loBar >= 0 && i - loBar <= InpSweepGap)
           {
            if(g_r[i].low < g_r[loBar].low) { loBar = i; loKeep[nl - 1] = i; }
           }
         else { ArrayResize(loKeep, nl + 1); loKeep[nl++] = i; loBar = i; }
        }
     }
   string dn = ShortToString(0x25BC), up = ShortToString(0x25B2);     // down / up arrow
   for(int k = 0; k < nh; k++)
     {
      int i = hiKeep[k];
      TagBox("W_H" + IntegerToString(i), g_r[i].time, g_r[i].high + 0.7 * g_atr[i], (InpSweepWord ? "Sweep " : "") + dn, C'255,45,70', C'30,30,30', 9, false);
     }
   for(int k = 0; k < nl; k++)
     {
      int i = loKeep[k];
      TagBox("W_L" + IntegerToString(i), g_r[i].time, g_r[i].low - 0.7 * g_atr[i], up + (InpSweepWord ? " Sweep" : ""), C'29,211,167', C'30,30,30', 9, true);
     }
  }
void DrawBoxes()
  {
   DelAll(PFX + "B_");
   int c = g_n - 2;
   datetime xr = Tf(InpBoxExt);
   if(InpShowBos)
     {
      int a0 = MathMax(0, g_nbos - 6);
      for(int k = a0; k < g_nbos; k++)
        {
         int i = g_bosB[k];
         string nm = g_bosC[k] ? "CHoCH" : "BOS";
         double a = g_atr[i];
         if(g_bosU[k]) TagBox("B_S" + IntegerToString(k), g_r[i].time, g_r[i].high + 0.3 * a, nm + " UP", C'0,120,100', clrWhite, 8, false);
         else TagBox("B_S" + IntegerToString(k), g_r[i].time, g_r[i].low - 0.3 * a, nm + " DOWN", C'190,40,40', clrWhite, 8, true);
        }
     }
   if(InpShowOb)
     {
      int a0 = MathMax(0, g_nob - InpObKeep);
      for(int k = a0; k < g_nob; k++)
        {
         string id = "B_OB" + IntegerToString(k);
         Rect(id, g_r[g_obB[k]].time, g_obT[k], xr, g_obL[k], g_obU[k] ? C'0,150,70' : C'210,40,50', g_obU[k] ? C'218,244,224' : C'250,222,222', true);
         Txt(id + "T", g_r[g_obB[k]].time, g_obT[k], g_obU[k] ? "Bull OB" : "Bear OB", g_obU[k] ? C'0,130,60' : C'200,30,45', 10, ANCHOR_LEFT_UPPER, "Arial Bold");
        }
     }
   if(InpShowStar)
     {
      int shown = 0;
      for(int k = g_nst - 1; k >= 0 && shown < InpStarKeep; k--)
        {
         if(!g_stA[k]) continue;
         shown++;
         string id = "B_ST" + IntegerToString(k);
         Rect(id, g_r[g_stB[k]].time, g_stT[k], Tf(InpBoxExt), g_stL[k], g_stU[k] ? clrGreen : clrRed, g_stU[k] ? C'218,244,224' : C'250,222,222', true);
         TagBox(id + "T", g_r[g_stB[k]].time + (datetime)(2 * PeriodSeconds()), g_stT[k], g_stU[k] ? "MOS" : "EVS", g_stU[k] ? C'0,150,70' : C'210,40,50', clrWhite, 8, false);
        }
     }
   if(InpRangeBoxes)
     {
      int a0 = MathMax(0, g_nrg - InpRangeKeep);
      for(int k = a0; k < g_nrg; k++)
        {
         string id = "B_RG" + IntegerToString(k);
         Rect(id, g_r[g_rgB[k]].time, g_rgH[k], Tf(InpBoxExt), g_rgL[k], C'150,80,200', C'238,228,248', true);
         TagBox(id + "T", g_r[g_rgB[k]].time + (datetime)(2 * PeriodSeconds()), g_rgH[k], g_rgT[k], g_rgU[k] ? C'0,150,70' : C'210,40,50', clrWhite, 8, false);
        }
     }
   if(g_inRange && InpActiveRange)
      Rect("B_AR", g_r[MathMax(0, g_n - 1 - InpAccLen)].time, g_hiR, Tf(2), g_loR, C'150,80,200', C'242,236,250', true);
  }

// fast / slow / higher-trend EMA lines + a label on each (lines redrawn only on a new bar)
void DrawEma()
  {
   if(!InpEmaLines) { DelAll(PFX + "EM_"); DelAll(PFX + "EL_"); return; }
   int last = g_n - 2;
   if(last < 2) return;
   if(g_r[last].time != g_emaBar)
     {
      g_emaBar = g_r[last].time;
      DelAll(PFX + "EM_");
      int a0 = MathMax(1, last - InpEmaBars);
      for(int i = a0; i <= last; i++)
        {
         string k = IntegerToString(i);
         Tline("EM_F" + k, g_r[i - 1].time, g_ef[i - 1], g_r[i].time, g_ef[i], clrDodgerBlue, 1, STYLE_SOLID, false);
         Tline("EM_S" + k, g_r[i - 1].time, g_es[i - 1], g_r[i].time, g_es[i], clrOrange, 1, STYLE_SOLID, false);
         if(UseM1())
            Tline("EM_H" + k, g_r[i - 1].time, g_eh[i - 1], g_r[i].time, g_eh[i], clrGray, 1, STYLE_SOLID, false);
        }
     }
   DelAll(PFX + "EL_");
   int c = g_n - 1;
   bool m1 = UseM1();
   int fl = m1 ? InpEmaFastM1 : InpEmaFastO;
   int sl = m1 ? InpEmaSlowM1 : InpEmaSlowO;
   string tx[3];
   double w0, h0;
   tx[0] = "EMA fast " + IntegerToString(fl) + "  " + Fmt(g_ef[c]);
   tx[1] = "EMA slow " + IntegerToString(sl) + "  " + Fmt(g_es[c]);
   tx[2] = "Higher-trend EMA " + IntegerToString(InpHtfLen) + "  " + Fmt(g_eh[c]);
   int n = m1 ? 3 : 2;
   double p[3], d[];
   p[0] = g_ef[c]; p[1] = g_es[c]; p[2] = g_eh[c];
   double gap = TagHeight(tx[0], 8) * 1.05;
   double pp[];
   ArrayResize(pp, n);
   for(int k = 0; k < n; k++) pp[k] = p[k];
   Declutter(pp, n, gap, d);
   // labels start a few bars right of the last bar (left edge fixed, so the three line up)
   double wMax = 0;
   for(int k = 0; k < n; k++) { TextPx(tx[k], 8, w0, h0); if(w0 > wMax) wMax = w0; }
   double pxW = (double)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS);
   double bars = (double)ChartGetInteger(0, CHART_WIDTH_IN_BARS);
   int halfBars = (int)MathCeil((wMax / 2.0) / MathMax(pxW, 1.0) * bars);
   datetime tl = Tf(InpEmaLblOff + halfBars);
   color bg[3];
   bg[0] = clrDodgerBlue; bg[1] = clrDarkOrange; bg[2] = clrDimGray;
   string id[3] = {"EL_F", "EL_S", "EL_H"};
   for(int k = 0; k < n; k++)
     {
      // thin connector from the line end to the label
      Tline(id[k] + "C", g_r[c].time, p[k], Tf(InpEmaLblOff), d[k], bg[k], 1, STYLE_DOT, false);
      TagBoxC(id[k], tl, d[k], tx[k], bg[k], clrWhite, 8);
     }
  }
void PanelRow(const int row, const string left, const string right, const color c)
  {
   int y = 8 + row * 18;
   string n1 = PFX + "D_L" + IntegerToString(row), n2 = PFX + "D_R" + IntegerToString(row);
   bool rt = (InpDirCorner == CORNER_RIGHT_UPPER || InpDirCorner == CORNER_RIGHT_LOWER);
   int xl = rt ? 250 : 8, xr = rt ? 8 : 130;
   if(ObjectFind(0, n1) < 0) ObjectCreate(0, n1, OBJ_LABEL, 0, 0, 0);
   if(ObjectFind(0, n2) < 0) ObjectCreate(0, n2, OBJ_LABEL, 0, 0, 0);
   ENUM_ANCHOR_POINT an = rt ? ANCHOR_RIGHT_UPPER : ANCHOR_LEFT_UPPER;
   ObjectSetInteger(0, n1, OBJPROP_CORNER, InpDirCorner); ObjectSetInteger(0, n2, OBJPROP_CORNER, InpDirCorner);
   ObjectSetInteger(0, n1, OBJPROP_ANCHOR, an); ObjectSetInteger(0, n2, OBJPROP_ANCHOR, an);
   ObjectSetInteger(0, n1, OBJPROP_XDISTANCE, rt ? 175 : 10); ObjectSetInteger(0, n2, OBJPROP_XDISTANCE, rt ? 10 : 120);
   ObjectSetInteger(0, n1, OBJPROP_YDISTANCE, y); ObjectSetInteger(0, n2, OBJPROP_YDISTANCE, y);
   ObjectSetString(0, n1, OBJPROP_TEXT, left); ObjectSetString(0, n2, OBJPROP_TEXT, right);
   ObjectSetString(0, n1, OBJPROP_FONT, "Arial"); ObjectSetString(0, n2, OBJPROP_FONT, "Arial Bold");
   ObjectSetInteger(0, n1, OBJPROP_FONTSIZE, 8); ObjectSetInteger(0, n2, OBJPROP_FONTSIZE, 8);
   ObjectSetInteger(0, n1, OBJPROP_COLOR, clrSilver); ObjectSetInteger(0, n2, OBJPROP_COLOR, c);
   ObjectSetInteger(0, n1, OBJPROP_SELECTABLE, false); ObjectSetInteger(0, n2, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, n1, OBJPROP_HIDDEN, true); ObjectSetInteger(0, n2, OBJPROP_HIDDEN, true);
  }
void DrawPanel()
  {
   if(!InpShowDir) { DelAll(PFX + "D_"); return; }
   int c = g_n - 2;
   if(c < 30) return;
   string bg = PFX + "D_BG";
   if(ObjectFind(0, bg) < 0) ObjectCreate(0, bg, OBJ_RECTANGLE_LABEL, 0, 0, 0);
   bool rt = (InpDirCorner == CORNER_RIGHT_UPPER || InpDirCorner == CORNER_RIGHT_LOWER);
   ObjectSetInteger(0, bg, OBJPROP_CORNER, InpDirCorner);
   ObjectSetInteger(0, bg, OBJPROP_XDISTANCE, 4); ObjectSetInteger(0, bg, OBJPROP_YDISTANCE, 4);
   ObjectSetInteger(0, bg, OBJPROP_XSIZE, 280); ObjectSetInteger(0, bg, OBJPROP_YSIZE, 12 + 11 * 18);
   ObjectSetInteger(0, bg, OBJPROP_BGCOLOR, C'25,25,30'); ObjectSetInteger(0, bg, OBJPROP_BORDER_TYPE, BORDER_FLAT);
   ObjectSetInteger(0, bg, OBJPROP_COLOR, clrDimGray);
   ObjectSetInteger(0, bg, OBJPROP_SELECTABLE, false); ObjectSetInteger(0, bg, OBJPROP_HIDDEN, true);
   double a = g_atr[c];
   double tgt = g_r[c].close + (g_bias / 100.0) * InpFcBiasW * a * InpFcBars;
   if(!InpFcUseBias) tgt = g_r[c].close;
   double band = a * MathSqrt(InpFcBars) * 0.5;
   color mc = g_bias >= InpDirWeak ? clrLime : (g_bias <= -InpDirWeak ? clrRed : clrGray);
   string arr = g_bias >= InpDirWeak ? "UP " : (g_bias <= -InpDirWeak ? "DOWN " : "- ");
   PanelRow(0, "MARKET DIRECTION", arr + g_biasTxt, mc);
   PanelRow(1, "Bias score", (g_bias >= 0 ? "+" : "") + IntegerToString((int)MathRound(g_bias)) + " / 100  (" + IntegerToString(g_agree) + "/6 agree)", mc);
   PanelRow(2, "EMA trend", g_ef[c] > g_es[c] ? "Up (fast above slow)" : "Down (fast below slow)", g_ef[c] > g_es[c] ? clrLime : clrRed);
   PanelRow(3, "HTF " + StringSubstr(EnumToString(InpDirTf), 7), g_cc[3] > 0 ? "Bullish" : (g_cc[3] < 0 ? "Bearish" : "Mixed"), g_cc[3] > 0 ? clrLime : (g_cc[3] < 0 ? clrRed : clrGray));
   PanelRow(4, "Structure", g_cc[4] > 0 ? "HH + HL (up)" : (g_cc[4] < 0 ? "LH + LL (down)" : "Mixed"), g_cc[4] > 0 ? clrLime : (g_cc[4] < 0 ? clrRed : clrGray));
   PanelRow(5, "RSI 14", DoubleToString(g_rsi, 1), g_rsi > 55 ? clrLime : (g_rsi < 45 ? clrRed : clrWhite));
   PanelRow(6, "Volume", g_va[c] > 0 ? DoubleToString((double)g_r[c].tick_volume / g_va[c], 2) + "x average" : "-", clrWhite);
   PanelRow(7, "Forecast " + IntegerToString(InpFcBars) + " bars", Fmt(tgt) + "  (" + (tgt >= g_r[c].close ? "+" : "") + DoubleToString(a > 0 ? (tgt - g_r[c].close) / a : 0, 1) + " ATR)", tgt >= g_r[c].close ? clrLime : clrRed);
   PanelRow(8, "Likely range", Fmt(tgt - band) + " - " + Fmt(tgt + band), clrWhite);
   // live (still forming) candle: read the price now, advance both EMAs by one step
   double lc = iClose(_Symbol, _Period, 0), lo = iOpen(_Symbol, _Period, 0);
   double p1 = g_c1[g_n - 2], p2 = g_c2[g_n - 2];
   double e1 = p1 + (lc - p1) * 2.0 / (InpCmpFast + 1.0);
   double e2 = p2 + (lc - p2) * 2.0 / (InpCmpSlow + 1.0);
   double dd = e1 - e2;
   PanelRow(9, "EMA " + IntegerToString(InpCmpFast) + " vs " + IntegerToString(InpCmpSlow), (dd > 0 ? "above (+" : "below (") + DoubleToString(dd, 2) + ")", dd > 0 ? clrLime : clrRed);
   PanelRow(10, "Live candle body", BodyStr(MathAbs(lc - lo), g_atr[g_n - 2]), lc >= lo ? clrLime : clrRed);
  }

void DrawSR()
  {
   DelAll(PFX + "R_");
   if(!InpShowSR || g_nsr == 0) return;
   int c = g_n - 2;
   double px = g_r[c].close, atr = g_atr[c];
   int used[];
   ArrayResize(used, g_nsr);
   ArrayInitialize(used, 0);
   datetime xr = Tf(InpSrExtend);
   for(int side = 0; side < 2; side++)
     {
      for(int pass = 0; pass < InpSrMaxSide; pass++)
        {
         int best = -1;
         double bd = DBL_MAX;
         for(int i = 0; i < g_nsr; i++)
           {
            if(used[i] != 0 || g_srT[i] < InpSrMinTouch) continue;
            bool ok = (side == 0) ? g_srP[i] > px : g_srP[i] <= px;
            double dd = MathAbs(g_srP[i] - px);
            if(ok && dd < bd) { bd = dd; best = i; }
           }
         if(best < 0) break;
         used[best] = 1;
         bool isR = (side == 0);
         color col = isR ? C'255,59,92' : C'0,170,90';
         double pr = g_srP[best];
         string id = "R_" + IntegerToString(side) + "_" + IntegerToString(pass);
         datetime t0 = g_r[MathMax(0, g_srB[best] - InpSrLen)].time;
         if(InpSrZone) Rect(id + "Z", t0, pr + 0.12 * atr, xr, pr - 0.12 * atr, col, isR ? C'255,226,230' : C'214,244,224', true, true);
         Tline(id + "L", t0, pr, xr, pr, col, InpSrWidth, STYLE_SOLID, false);
         string tx = (isR ? "RESISTANCE " : "SUPPORT ") + Fmt(pr) + (g_srT[best] > 1 ? "  x" + IntegerToString(g_srT[best]) : "")
                     + "  (" + (isR ? "+" : "-") + DoubleToString(MathAbs(pr - px) / MathMax(atr, _Point), 1) + " ATR)";
         double pxW = (double)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS);
         double wb  = (double)ChartGetInteger(0, CHART_WIDTH_IN_BARS);
         double shf = ChartGetDouble(0, CHART_SHIFT_SIZE);               // right margin, percent of the chart width
         double halfBars = (StringLen(tx) * 9 * 0.85 + 8.0) / MathMax(pxW, 1.0) * wb / 2.0;
         double centre = wb * shf / 100.0 - halfBars - 1.0;              // label fully inside the right margin
         if(centre < 2) centre = 2;                                      // narrow margin: keep it next to the last bar
         TagBox(id + "T", g_r[g_n - 1].time + (datetime)((long)MathRound(centre) * PeriodSeconds()), pr + (isR ? 0.12 : -0.12) * atr, tx, col, clrWhite, 9, !isR);
        }
     }
  }

void FullUpdate(const bool silent)
  {
   Analyse();
   if(g_n < 300) return;
   for(int k = 0; k < g_ns; k++) CheckEvents(g_sig[k], silent);
   Direction();
   DrawSignals();
   DrawLive();
   DrawForecast();
   DrawStructure();
   DrawBoxes();
   DrawEma();
   DrawSR();
   DrawPatterns();
   DrawSweeps();
   DrawPanel();
   ChartRedraw();
  }

// between bars: use the live price for TP / SL hits of the running signals
void TickCheck()
  {
   if(g_ns == 0) return;
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   bool changed = false;
   for(int k = 0; k < g_ns; k++)
     {
      if(g_sig[k].st != 0) continue;
      double hi = g_sig[k].buy ? bid : ask;
      double lo = hi;
      bool a = g_sig[k].h1, b = g_sig[k].h2, c2 = g_sig[k].h3;
      int st0 = g_sig[k].st;
      TrackBar(g_sig[k], hi, lo);
      if(a != g_sig[k].h1 || b != g_sig[k].h2 || c2 != g_sig[k].h3 || st0 != g_sig[k].st)
        {
         changed = true;
         CheckEvents(g_sig[k], false);
        }
     }
   if(changed)
     {
      DrawSignals();
      DrawLive();
      ChartRedraw();
     }
  }

int OnInit()
  {
   ChartSetInteger(0, CHART_SHIFT, true);
   if(InpTheme)
     {
      ChartSetInteger(0, CHART_COLOR_BACKGROUND, clrWhite);
      ChartSetInteger(0, CHART_COLOR_FOREGROUND, clrBlack);
      ChartSetInteger(0, CHART_SHOW_GRID, false);
      ChartSetInteger(0, CHART_MODE, CHART_CANDLES);
      ChartSetInteger(0, CHART_COLOR_CANDLE_BULL, C'38,166,154');
      ChartSetInteger(0, CHART_COLOR_CANDLE_BEAR, C'239,83,80');
      ChartSetInteger(0, CHART_COLOR_CHART_UP, C'38,166,154');
      ChartSetInteger(0, CHART_COLOR_CHART_DOWN, C'239,83,80');
      ChartSetInteger(0, CHART_COLOR_CHART_LINE, C'38,166,154');
     }
   ChartSetDouble(0, CHART_SHIFT_SIZE, 30.0);
   g_init = false;
   g_lastBar = 0;
   if(InpTgOn && (InpTgToken == "" || InpTgChatId == ""))
      Print("GoldSMC Signal: Telegram is on but the token or chat id is empty. Messages will not be sent.");
   g_hF = iMA(_Symbol, InpDirTf, InpDirFast, 0, MODE_EMA, PRICE_CLOSE);
   g_hS = iMA(_Symbol, InpDirTf, InpDirSlow, 0, MODE_EMA, PRICE_CLOSE);
   EventSetTimer(1);
   return INIT_SUCCEEDED;
  }
void OnDeinit(const int reason)
  {
   EventKillTimer();
   if(g_hF != INVALID_HANDLE) IndicatorRelease(g_hF);
   if(g_hS != INVALID_HANDLE) IndicatorRelease(g_hS);
   g_emaBar = 0;
   DelAll(PFX);
   Comment("");
  }
void OnTimer()
  {
   if(g_init)
     {
      g_tmr++;
      if(InpRefreshSec > 0 && g_tmr >= InpRefreshSec)
        {
         g_tmr = 0;
         datetime bt = iTime(_Symbol, _Period, 0);
         if(bt != g_lastBar)
           {
            g_lastBar = bt;
            FullUpdate(false);
           }
         else
           {
            TickCheck();
            Direction();
            DrawLive();
            DrawForecast();
            DrawStructure();
            DrawPanel();
            ChartRedraw();
           }
         Comment("GoldSMC Signal v5.21  ", UseM1() ? "M1 scalp preset" : "Original preset", "   refresh ", IntegerToString(InpRefreshSec), "s   ", g_tgStatus);
        }
      return;
     }
   if(!g_init)
     {
      FullUpdate(true);                       // first run: mark everything old as already sent
      g_init = (g_n >= 300);
      if(g_init)
        {
         g_lastBar = iTime(_Symbol, _Period, 0);
         if(InpTgTest && InpTgOn)
           {
            string tf = StringSubstr(EnumToString((ENUM_TIMEFRAMES)_Period), 7);
            if(InpTgHtml) SendTelegram("<b>GoldSMC signal connected</b>: <code>" + HtmlEsc(_Symbol) + "</code> " + HtmlEsc(tf), true);
            else SendTelegram("GoldSMC signal connected: " + _Symbol + " " + tf, false);
           }
        }
     }
  }
void OnTick()
  {
   if(!g_init) return;
   datetime bt = iTime(_Symbol, _Period, 0);
   if(bt != g_lastBar)
     {
      g_lastBar = bt;
      FullUpdate(false);
     }
   else
      TickCheck();
   Comment("GoldSMC Signal v5.21  ", UseM1() ? "M1 scalp preset" : "Original preset", "   ", g_tgStatus);
  }
//+------------------------------------------------------------------+
