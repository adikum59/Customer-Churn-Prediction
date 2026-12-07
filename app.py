"""ChurnSense – Customer Churn Prediction dashboard (Streamlit)."""
import io
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

ROOT = Path(__file__).resolve().parent
TARGET = "Churn Value"

st.set_page_config(page_title="ChurnSense · Customer Churn Prediction", page_icon="📉", layout="wide",
                   initial_sidebar_state="expanded")

# --------------------------------------------------------------------------- theme
PRIMARY, ACCENT, DANGER, WARN, OK = "#4F46E5", "#06B6D4", "#E11D48", "#F59E0B", "#10B981"
INK, MUTED, BORDER, SURFACE = "#0F172A", "#64748B", "#E2E8F0", "#FFFFFF"
CHURN_COLORS = {"Churned": DANGER, "Stayed": PRIMARY}

st.markdown(f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
html, body, [class*="css"], .stMarkdown, .stText, button, input, select, textarea {{ font-family: 'Inter', sans-serif; }}
.stApp {{ background: #F6F7FB; }}
.block-container {{ padding-top: 1.6rem; padding-bottom: 3rem; max-width: 1320px; }}
[data-testid="stSidebar"] {{ background: linear-gradient(180deg, #111827 0%, #1E1B4B 100%); }}
[data-testid="stSidebar"] * {{ color: #E5E7EB !important; }}
[data-testid="stSidebar"] [role="radiogroup"] label {{ padding: .55rem .8rem; border-radius: 10px; margin-bottom: .2rem;
    transition: background .15s; width: 100%; }}
[data-testid="stSidebar"] [role="radiogroup"] label:hover {{ background: rgba(255,255,255,.08); }}
[data-testid="stSidebar"] [role="radiogroup"] label:has(input:checked),
[data-testid="stSidebar"] [role="radiogroup"] label[data-selected="true"] {{ background: rgba(99,102,241,.35); }}
[data-testid="stSidebar"] [data-testid="stRadioOption"] > div > div:first-child:not([data-testid]) {{ display: none; }}
[data-testid="stSidebar"] [data-testid="stRadioOption"] p {{ font-size: .95rem; font-weight: 500; }}
.brand {{ display:flex; align-items:center; gap:.7rem; margin:.2rem 0 1.4rem; }}
.brand-logo {{ width:42px; height:42px; border-radius:12px; display:grid; place-items:center; font-size:1.35rem;
    background: linear-gradient(135deg, {PRIMARY}, {ACCENT}); }}
.brand-name {{ font-size:1.25rem; font-weight:800; letter-spacing:-.02em; }}
.brand-sub {{ font-size:.72rem; opacity:.7; text-transform:uppercase; letter-spacing:.12em; }}
.hero {{ background: linear-gradient(120deg, #1E1B4B 0%, {PRIMARY} 55%, {ACCENT} 120%); border-radius: 22px;
    padding: 2.1rem 2.3rem; color: white; margin-bottom: 1.4rem; position: relative; overflow: hidden; }}
.hero:after {{ content:""; position:absolute; right:-60px; top:-60px; width:260px; height:260px; border-radius:50%;
    background: rgba(255,255,255,.08); }}
.hero h1 {{ color:white; font-size:2.1rem; font-weight:800; letter-spacing:-.03em; margin:0 0 .4rem; padding:0; }}
.hero p {{ color: rgba(255,255,255,.85); font-size:1.02rem; margin:0; max-width: 760px; }}
.eyebrow {{ display:inline-block; font-size:.72rem; font-weight:700; letter-spacing:.14em; text-transform:uppercase;
    background: rgba(255,255,255,.16); padding:.3rem .7rem; border-radius:999px; margin-bottom:.8rem; }}
.page-title {{ font-size:1.75rem; font-weight:800; color:{INK}; letter-spacing:-.02em; margin:0; }}
.page-sub {{ color:{MUTED}; margin:.2rem 0 1.2rem; }}
.kpi {{ background:{SURFACE}; border:1px solid {BORDER}; border-radius:16px; padding:1.05rem 1.2rem;
    box-shadow: 0 1px 2px rgba(15,23,42,.04); height:100%; }}
.kpi-label {{ color:{MUTED}; font-size:.76rem; font-weight:600; text-transform:uppercase; letter-spacing:.05em;
    white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding-top:.55rem; }}
.kpi-value {{ color:{INK}; font-size:1.75rem; font-weight:800; letter-spacing:-.02em; margin-top:.25rem; }}
.kpi-note {{ font-size:.8rem; margin-top:.15rem; color:{MUTED}; }}
.kpi-icon {{ float:right; width:38px; height:38px; border-radius:10px; display:grid; place-items:center; font-size:1.1rem; }}
.card {{ background:{SURFACE}; border:1px solid {BORDER}; border-radius:16px; padding:1.2rem 1.3rem; margin-bottom:1rem; }}
.card h4 {{ margin:0 0 .2rem; color:{INK}; font-weight:700; }}
.muted {{ color:{MUTED}; font-size:.88rem; }}
.section {{ font-size:1.05rem; font-weight:700; color:{INK}; margin:1.2rem 0 .5rem; }}
.risk-badge {{ display:inline-block; padding:.35rem .9rem; border-radius:999px; font-weight:700; font-size:.9rem; }}
.factor {{ display:flex; justify-content:space-between; align-items:center; padding:.6rem .8rem; border-radius:10px;
    background:#F8FAFC; border:1px solid {BORDER}; margin-bottom:.45rem; font-size:.92rem; }}
.factor b {{ color:{INK}; }}
.pill {{ font-size:.78rem; font-weight:700; padding:.15rem .55rem; border-radius:999px; }}
.tip {{ padding:.65rem .85rem; border-left:4px solid {OK}; background:#ECFDF5; border-radius:8px; margin-bottom:.45rem;
    font-size:.92rem; color:#065F46; }}
div[data-testid="stForm"] {{ background:{SURFACE}; border:1px solid {BORDER}; border-radius:16px; padding:1.3rem 1.4rem; }}
.stButton > button, .stDownloadButton > button, div[data-testid="stFormSubmitButton"] > button {{
    background: linear-gradient(135deg, {PRIMARY}, #6366F1); color:white; border:0; border-radius:10px; font-weight:600;
    padding:.6rem 1.3rem; }}
.stButton > button:hover, .stDownloadButton > button:hover, div[data-testid="stFormSubmitButton"] > button:hover {{
    filter: brightness(1.08); color:white; }}
.stTabs [data-baseweb="tab-list"] {{ gap:.4rem; }}
.stTabs [data-baseweb="tab"] {{ background:{SURFACE}; border:1px solid {BORDER}; border-radius:10px; padding:.4rem 1rem; }}
.stTabs [aria-selected="true"] {{ background:{PRIMARY}; color:white !important; border-color:{PRIMARY}; }}
.footer {{ text-align:center; color:{MUTED}; font-size:.8rem; margin-top:2.5rem; }}
#MainMenu, footer {{ visibility:hidden; }}
</style>
""", unsafe_allow_html=True)


# --------------------------------------------------------------------------- data & model
@st.cache_resource(show_spinner=False)
def load_model():
    model = joblib.load(ROOT / "customer_churn_model.pkl")
    scaler = joblib.load(ROOT / "scaler.pkl")
    features = joblib.load(ROOT / "feature_names.pkl")
    return model, scaler, features


@st.cache_data(show_spinner=False)
def load_data():
    df = pd.read_csv(ROOT / "customer_churn_cleaned.csv")
    df["Churn"] = np.where(df[TARGET] == 1, "Churned", "Stayed")
    df["Tenure Group"] = pd.cut(df["Tenure Months"], [0, 12, 24, 48, 72], labels=["0–12 m", "13–24 m", "25–48 m", "49–72 m"])
    return df


@st.cache_data(show_spinner=False)
def load_metrics():
    p = ROOT / "model_metrics.json"
    return json.loads(p.read_text()) if p.exists() else None


model, scaler, FEATURES = load_model()
df = load_data()
METRICS = load_metrics()
INPUT_COLS = [c for c in pd.read_csv(ROOT / "customer_churn_cleaned.csv", nrows=0).columns if c != TARGET]
CATEGORIES = {c: sorted(df[c].astype(str).unique().tolist()) for c in INPUT_COLS if not pd.api.types.is_numeric_dtype(df[c])}
INTERNET_ADDONS = ["Online Security", "Online Backup", "Device Protection", "Tech Support", "Streaming TV", "Streaming Movies"]


def encode(raw: pd.DataFrame) -> np.ndarray:
    """One-hot encode raw customer rows exactly like training (get_dummies, drop_first) and scale."""
    X = pd.get_dummies(raw[INPUT_COLS])
    X = X.reindex(columns=FEATURES, fill_value=0).astype(float)
    return scaler.transform(X)


def predict_proba(raw: pd.DataFrame) -> np.ndarray:
    return model.predict_proba(encode(raw))[:, 1]


def risk_level(p: float):
    if p >= 0.6:
        return "High risk", DANGER, "#FFE4E6"
    if p >= 0.3:
        return "Medium risk", WARN, "#FEF3C7"
    return "Low risk", OK, "#D1FAE5"


def kpi(col, label, value, note="", icon="", tint="#EEF2FF"):
    icon_html = f'<div class="kpi-icon" style="background:{tint}">{icon}</div>' if icon else ""
    col.markdown(f"""<div class="kpi">{icon_html}
        <div class="kpi-label">{label}</div><div class="kpi-value">{value}</div><div class="kpi-note">{note}</div></div>""",
                 unsafe_allow_html=True)


def header(title, sub):
    st.markdown(f'<p class="page-title">{title}</p><p class="page-sub">{sub}</p>', unsafe_allow_html=True)


def style_fig(fig, h=340, legend=True):
    fig.update_layout(height=h, margin=dict(l=10, r=10, t=40, b=10), paper_bgcolor="rgba(0,0,0,0)",
                      plot_bgcolor="rgba(0,0,0,0)", font=dict(family="Inter, sans-serif", color=INK, size=13),
                      title_font=dict(size=15), showlegend=legend,
                      legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1, title=None))
    fig.update_xaxes(showgrid=False, linecolor=BORDER)
    fig.update_yaxes(gridcolor="#EEF0F5", zeroline=False)
    return fig


def churn_rate_chart(col, title, order=None):
    g = df.groupby(col, observed=True)[TARGET].agg(["mean", "size"]).reset_index()
    g["Churn rate"] = g["mean"] * 100
    if order:
        g[col] = pd.Categorical(g[col], order, ordered=True); g = g.sort_values(col)
    else:
        g = g.sort_values("Churn rate", ascending=False)
    fig = px.bar(g, x=col, y="Churn rate", text=g["Churn rate"].map("{:.1f}%".format), title=title,
                 color="Churn rate", color_continuous_scale=[[0, "#C7D2FE"], [1, PRIMARY]],
                 hover_data={"size": True, "mean": False})
    fig.update_traces(textposition="outside", marker_line_width=0, cliponaxis=False)
    fig.update_coloraxes(showscale=False)
    fig.update_yaxes(title="Churn rate (%)", range=[0, g["Churn rate"].max() * 1.25])
    fig.update_xaxes(title=None)
    return style_fig(fig, legend=False)


# --------------------------------------------------------------------------- sidebar
with st.sidebar:
    st.markdown("""<div class="brand"><div class="brand-logo">📉</div>
        <div><div class="brand-name">ChurnSense</div><div class="brand-sub">Churn Intelligence</div></div></div>""",
                unsafe_allow_html=True)
    page = st.radio("Navigation", ["🏠  Overview", "🔮  Predict Churn", "📤  Batch Prediction", "📊  Data Explorer",
                                   "🧠  Model Performance", "ℹ️  About"], label_visibility="collapsed")
    st.markdown("---")
    churn_rate = df[TARGET].mean()
    st.markdown(f"""<div style="font-size:.8rem;opacity:.75">DATASET</div>
        <div style="font-size:1.05rem;font-weight:700">Telco Customer Churn</div>
        <div style="font-size:.85rem;opacity:.8">{len(df):,} customers · {churn_rate:.1%} churn</div>""",
                unsafe_allow_html=True)
    if METRICS:
        st.markdown(f"""<div style="margin-top:1rem;font-size:.8rem;opacity:.75">MODEL</div>
            <div style="font-size:1.05rem;font-weight:700">Gradient Boosting</div>
            <div style="font-size:.85rem;opacity:.8">Accuracy {METRICS['accuracy']:.1%} · ROC-AUC {METRICS['roc_auc']:.3f}</div>""",
                    unsafe_allow_html=True)

# =========================================================================== OVERVIEW
if page.endswith("Overview"):
    st.markdown("""<div class="hero"><span class="eyebrow">Customer analytics · Machine learning</span>
        <h1>Predict churn before it happens.</h1>
        <p>ChurnSense analyses telecom customer behaviour, explains what drives customers to leave and scores any
        customer's churn risk in real time, so retention teams can act early.</p></div>""", unsafe_allow_html=True)

    churned = int(df[TARGET].sum())
    rev_risk = df.loc[df[TARGET] == 1, "Monthly Charges"].sum()
    c1, c2, c3, c4 = st.columns(4)
    kpi(c1, "Total customers", f"{len(df):,}", "in the cleaned dataset", "👥", "#EEF2FF")
    kpi(c2, "Churned", f"{churned:,}", f"{churned/len(df):.1%} churn rate", "🚪", "#FFE4E6")
    kpi(c3, "Retained", f"{len(df)-churned:,}", f"{1-churned/len(df):.1%} retention", "🤝", "#D1FAE5")
    kpi(c4, "Monthly revenue lost", f"${rev_risk:,.0f}", "monthly charges of churned customers", "💸", "#FEF3C7")

    st.markdown('<div class="section">What drives churn?</div>', unsafe_allow_html=True)
    a, b = st.columns(2)
    with a:
        st.plotly_chart(churn_rate_chart("Contract", "Churn rate by contract type"), width="stretch")
    with b:
        st.plotly_chart(churn_rate_chart("Tenure Group", "Churn rate by tenure", ["0–12 m", "13–24 m", "25–48 m", "49–72 m"]),
                        width="stretch")
    a, b = st.columns(2)
    with a:
        st.plotly_chart(churn_rate_chart("Internet Service", "Churn rate by internet service"), width="stretch")
    with b:
        st.plotly_chart(churn_rate_chart("Payment Method", "Churn rate by payment method"), width="stretch")

    a, b = st.columns([1, 1.4])
    with a:
        pie = px.pie(df, names="Churn", hole=.62, color="Churn", color_discrete_map=CHURN_COLORS, title="Customer split")
        pie.update_traces(textinfo="percent", textfont_size=14)
        pie.add_annotation(text=f"<b>{len(df):,}</b><br>customers", showarrow=False, font=dict(size=15))
        st.plotly_chart(style_fig(pie), width="stretch")
    with b:
        hist = px.histogram(df, x="Monthly Charges", color="Churn", nbins=40, barmode="overlay", opacity=.75,
                            color_discrete_map=CHURN_COLORS, title="Monthly charges: churned vs stayed")
        hist.update_yaxes(title="Customers")
        st.plotly_chart(style_fig(hist), width="stretch")

    m2m = df[df["Contract"] == "Month-to-month"][TARGET].mean()
    two = df[df["Contract"] == "Two year"][TARGET].mean()
    new = df[df["Tenure Months"] <= 12][TARGET].mean()
    fib = df[df["Internet Service"] == "Fiber optic"][TARGET].mean()
    st.markdown('<div class="section">Key insights</div>', unsafe_allow_html=True)
    i1, i2, i3 = st.columns(3)
    i1.markdown(f'<div class="card"><h4>📄 Contracts matter most</h4><p class="muted">Month-to-month customers churn at '
                f'<b>{m2m:.1%}</b> vs only <b>{two:.1%}</b> on two-year contracts.</p></div>', unsafe_allow_html=True)
    i2.markdown(f'<div class="card"><h4>⏳ The first year is critical</h4><p class="muted">Customers in their first 12 months '
                f'churn at <b>{new:.1%}</b>, far above the {churn_rate:.1%} average.</p></div>', unsafe_allow_html=True)
    i3.markdown(f'<div class="card"><h4>🌐 Fiber users are at risk</h4><p class="muted">Fiber-optic customers churn at '
                f'<b>{fib:.1%}</b>, the highest of all internet types.</p></div>', unsafe_allow_html=True)

# =========================================================================== PREDICT
elif page.endswith("Predict Churn"):
    header("Predict customer churn", "Enter a customer's details to get an instant churn-risk score and retention advice.")

    st.markdown('<div class="section">1 · Customer profile</div>', unsafe_allow_html=True)
    c1, c2, c3, c4 = st.columns(4)
    gender = c1.selectbox("Gender", ["Female", "Male"])
    senior = c2.selectbox("Senior citizen", ["No", "Yes"])
    partner = c3.selectbox("Partner", ["No", "Yes"])
    dependents = c4.selectbox("Dependents", ["No", "Yes"])

    st.markdown('<div class="section">2 · Services</div>', unsafe_allow_html=True)
    c1, c2, c3 = st.columns(3)
    phone = c1.selectbox("Phone service", ["Yes", "No"])
    multiple = c2.selectbox("Multiple lines", ["No", "Yes"] if phone == "Yes" else ["No phone service"],
                            disabled=phone == "No")
    internet = c3.selectbox("Internet service", ["Fiber optic", "DSL", "No"])
    addon_opts = ["No", "Yes"] if internet != "No" else ["No internet service"]
    addons = {}
    cols = st.columns(3)
    for k, name in enumerate(INTERNET_ADDONS):
        addons[name] = cols[k % 3].selectbox(name, addon_opts, disabled=internet == "No", key=f"addon_{name}")

    st.markdown('<div class="section">3 · Account & billing</div>', unsafe_allow_html=True)
    c1, c2, c3 = st.columns(3)
    contract = c1.selectbox("Contract", ["Month-to-month", "One year", "Two year"])
    paperless = c2.selectbox("Paperless billing", ["Yes", "No"])
    payment = c3.selectbox("Payment method", ["Electronic check", "Mailed check", "Bank transfer (automatic)",
                                              "Credit card (automatic)"])
    c1, c2, c3 = st.columns(3)
    tenure = c1.slider("Tenure (months)", 1, 72, 12, help="How long the customer has been with the company")
    monthly = c2.number_input("Monthly charges ($)", min_value=18.0, max_value=120.0, value=70.0, step=0.5,
                              help="Range in the training data: $18.25 – $118.75")
    auto_total = c3.toggle("Estimate total charges", value=True, help="Total charges ≈ tenure × monthly charges")
    total = round(tenure * monthly, 2) if auto_total else c3.number_input("Total charges ($)", min_value=18.0,
                                                                           max_value=9000.0, value=float(round(tenure * monthly, 2)))
    if auto_total:
        c3.caption(f"Total charges: **${total:,.2f}**")

    go_btn = st.button("🔮  Predict churn risk", type="primary", width="stretch")
    if go_btn:
        raw = pd.DataFrame([{"Gender": gender, "Senior Citizen": senior, "Partner": partner, "Dependents": dependents,
                             "Tenure Months": tenure, "Phone Service": phone, "Multiple Lines": multiple,
                             "Internet Service": internet, **addons, "Contract": contract, "Paperless Billing": paperless,
                             "Payment Method": payment, "Monthly Charges": monthly, "Total Charges": total}])
        p = float(predict_proba(raw)[0])
        label, color, bg = risk_level(p)
        st.markdown("---")
        r1, r2 = st.columns([1, 1.3])
        with r1:
            gauge = go.Figure(go.Indicator(
                mode="gauge+number", value=p * 100, number={"suffix": "%", "font": {"size": 44, "color": INK}},
                gauge={"axis": {"range": [0, 100], "tickwidth": 0}, "bar": {"color": color, "thickness": .32},
                       "bgcolor": "#F1F5F9", "borderwidth": 0,
                       "steps": [{"range": [0, 30], "color": "#D1FAE5"}, {"range": [30, 60], "color": "#FEF3C7"},
                                 {"range": [60, 100], "color": "#FFE4E6"}]},
                title={"text": "Churn probability", "font": {"size": 16}}))
            gauge = style_fig(gauge, 300, False)
            gauge.update_layout(margin=dict(l=40, r=40, t=60, b=10))
            st.plotly_chart(gauge, width="stretch")
            verdict = "likely to <b>churn</b>" if p >= 0.5 else "likely to <b>stay</b>"
            st.markdown(f'<div style="text-align:center"><span class="risk-badge" style="background:{bg};color:{color}">'
                        f'{label}</span><p class="muted" style="margin-top:.6rem">The model predicts this customer is '
                        f'{verdict} (decision threshold 50%).</p></div>', unsafe_allow_html=True)
        with r2:
            st.markdown("**Risk factors present** <span class='muted'>(churn rate of similar customers in the data)</span>",
                        unsafe_allow_html=True)
            checks = [("Month-to-month contract", contract == "Month-to-month", df["Contract"] == "Month-to-month"),
                      ("Tenure of 12 months or less", tenure <= 12, df["Tenure Months"] <= 12),
                      ("Fiber-optic internet", internet == "Fiber optic", df["Internet Service"] == "Fiber optic"),
                      ("Pays by electronic check", payment == "Electronic check", df["Payment Method"] == "Electronic check"),
                      ("No online security", addons["Online Security"] == "No", df["Online Security"] == "No"),
                      ("No tech support", addons["Tech Support"] == "No", df["Tech Support"] == "No"),
                      ("Senior citizen", senior == "Yes", df["Senior Citizen"] == "Yes"),
                      ("Paperless billing", paperless == "Yes", df["Paperless Billing"] == "Yes")]
            present = [(n, df.loc[m, TARGET].mean()) for n, on, m in checks if on]
            if present:
                for n, r in sorted(present, key=lambda t: -t[1]):
                    c = DANGER if r > churn_rate else MUTED
                    st.markdown(f'<div class="factor"><b>{n}</b><span class="pill" style="background:#FFF1F2;color:{c}">'
                                f'{r:.0%} churn</span></div>', unsafe_allow_html=True)
            else:
                st.markdown('<div class="factor"><b>No major risk factors</b><span class="pill" style="background:#D1FAE5;'
                            f'color:{OK}">good</span></div>', unsafe_allow_html=True)
            tips = []
            if contract == "Month-to-month":
                tips.append("Offer a discounted one- or two-year contract to lock in the customer.")
            if tenure <= 12:
                tips.append("Enrol the customer in an onboarding / welcome-benefits programme for the first year.")
            if internet != "No" and (addons["Online Security"] == "No" or addons["Tech Support"] == "No"):
                tips.append("Bundle free online security or tech support for a few months.")
            if payment == "Electronic check":
                tips.append("Encourage automatic payment (bank transfer or credit card) with a small incentive.")
            if monthly > df["Monthly Charges"].quantile(.75):
                tips.append("Review the plan: charges are in the top 25% – a loyalty discount may help.")
            if not tips:
                tips.append("Keep up regular engagement – this customer profile is generally loyal.")
            st.markdown("**Recommended retention actions**")
            for t in tips:
                st.markdown(f'<div class="tip">✔ {t}</div>', unsafe_allow_html=True)

# =========================================================================== BATCH
elif page.endswith("Batch Prediction"):
    header("Batch prediction", "Upload a CSV of customers and score all of them at once.")
    template = df[INPUT_COLS].head(5)
    st.markdown(f'<div class="card"><h4>How it works</h4><p class="muted">The file needs these {len(INPUT_COLS)} columns '
                f'(same names and values as the training data). Download the template, fill in your customers and upload it. '
                f'A "Churn Value" column, if present, is ignored.</p></div>', unsafe_allow_html=True)
    st.download_button("⬇️  Download CSV template", template.to_csv(index=False).encode(), "churn_template.csv", "text/csv")
    up = st.file_uploader("Upload customers CSV", type=["csv"])
    if up is not None:
        try:
            data = pd.read_csv(up)
        except Exception as e:  # noqa: BLE001 – show any parse error to the user
            st.error(f"Could not read the file: {e}"); st.stop()
        missing = [c for c in INPUT_COLS if c not in data.columns]
        if missing:
            st.error("Missing columns: " + ", ".join(missing)); st.stop()
        problems = []
        for c, allowed in CATEGORIES.items():
            bad = sorted(set(data[c].dropna().astype(str)) - set(allowed))
            if bad:
                problems.append(f"**{c}**: unexpected value(s) {bad[:5]} – allowed {allowed}")
        for c in ["Tenure Months", "Monthly Charges", "Total Charges"]:
            data[c] = pd.to_numeric(data[c], errors="coerce")
        nulls = data[INPUT_COLS].isna().any(axis=1)
        if problems:
            st.error("Please fix these values:\n\n" + "\n\n".join(problems)); st.stop()
        if nulls.any():
            st.warning(f"{int(nulls.sum())} row(s) with empty or non-numeric values were skipped.")
            data = data[~nulls].copy()
        if data.empty:
            st.error("No valid rows to score."); st.stop()
        data["Churn Probability"] = predict_proba(data).round(4)
        data["Risk Level"] = data["Churn Probability"].map(lambda p: risk_level(p)[0])
        data["Prediction"] = np.where(data["Churn Probability"] >= .5, "Churn", "Stay")
        c1, c2, c3, c4 = st.columns(4)
        kpi(c1, "Customers scored", f"{len(data):,}", "", "📄")
        kpi(c2, "Predicted to churn", f"{(data['Prediction'] == 'Churn').sum():,}", f"{(data['Prediction'] == 'Churn').mean():.1%}", "🚪", "#FFE4E6")
        kpi(c3, "High risk", f"{(data['Risk Level'] == 'High risk').sum():,}", "probability ≥ 60%", "🔥", "#FFE4E6")
        kpi(c4, "Average risk", f"{data['Churn Probability'].mean():.1%}", "", "📈", "#FEF3C7")
        st.markdown("")
        a, b = st.columns([1, 1.6])
        with a:
            pie = px.pie(data, names="Risk Level", hole=.6, color="Risk Level", title="Risk distribution",
                         color_discrete_map={"High risk": DANGER, "Medium risk": WARN, "Low risk": OK})
            st.plotly_chart(style_fig(pie), width="stretch")
        with b:
            st.markdown("**Scored customers** (highest risk first)")
            first = ["Risk Level", "Churn Probability", "Prediction"]
            out = data.sort_values("Churn Probability", ascending=False)
            out = out[first + [c for c in out.columns if c not in first]]
            st.dataframe(out, width="stretch", height=360, hide_index=True,
                         column_config={"Churn Probability": st.column_config.ProgressColumn(
                             "Churn Probability", format="%.2f", min_value=0.0, max_value=1.0)})
        st.download_button("⬇️  Download results", out.to_csv(index=False).encode(), "churn_predictions.csv", "text/csv")

# =========================================================================== DATA EXPLORER
elif page.endswith("Data Explorer"):
    header("Data explorer", "Filter, explore and download the cleaned customer dataset.")
    f1, f2, f3, f4 = st.columns(4)
    contracts = f1.multiselect("Contract", CATEGORIES["Contract"], placeholder="All")
    internets = f2.multiselect("Internet service", CATEGORIES["Internet Service"], placeholder="All")
    churn_f = f3.selectbox("Churn status", ["All", "Churned", "Stayed"])
    ten = f4.slider("Tenure (months)", 1, 72, (1, 72))
    view = df.copy()
    if contracts: view = view[view["Contract"].isin(contracts)]
    if internets: view = view[view["Internet Service"].isin(internets)]
    if churn_f != "All": view = view[view["Churn"] == churn_f]
    view = view[view["Tenure Months"].between(*ten)]

    c1, c2, c3, c4 = st.columns(4)
    kpi(c1, "Rows", f"{len(view):,}", f"of {len(df):,}", "📄")
    kpi(c2, "Columns", f"{len(INPUT_COLS) + 1}", "19 features + target", "🧱")
    kpi(c3, "Churn rate", f"{view[TARGET].mean():.1%}" if len(view) else "–", "in this selection", "🚪", "#FFE4E6")
    kpi(c4, "Avg monthly charge", f"${view['Monthly Charges'].mean():,.2f}" if len(view) else "–", "", "💳", "#FEF3C7")
    st.markdown("")
    t1, t2, t3 = st.tabs(["Data", "Statistics", "Data quality"])
    with t1:
        st.dataframe(view.drop(columns=["Churn", "Tenure Group"]), width="stretch", height=440, hide_index=True)
        st.download_button("⬇️  Download filtered data", view.drop(columns=["Churn", "Tenure Group"]).to_csv(index=False).encode(),
                           "customer_churn_filtered.csv", "text/csv")
    with t2:
        st.dataframe(view[["Tenure Months", "Monthly Charges", "Total Charges", TARGET]].describe().T.round(2),
                     width="stretch")
        a, b = st.columns(2)
        with a:
            box = px.box(view, x="Churn", y="Tenure Months", color="Churn", color_discrete_map=CHURN_COLORS,
                         title="Tenure by churn status")
            st.plotly_chart(style_fig(box, legend=False), width="stretch")
        with b:
            sc = px.scatter(view.sample(min(len(view), 2000), random_state=1) if len(view) else view, x="Tenure Months",
                            y="Total Charges", color="Churn", color_discrete_map=CHURN_COLORS, opacity=.6,
                            title="Tenure vs total charges")
            st.plotly_chart(style_fig(sc), width="stretch")
    with t3:
        q = pd.DataFrame({"Column": df[INPUT_COLS + [TARGET]].columns,
                          "Type": df[INPUT_COLS + [TARGET]].dtypes.astype(str).values,
                          "Missing": df[INPUT_COLS + [TARGET]].isna().sum().values,
                          "Unique values": df[INPUT_COLS + [TARGET]].nunique().values})
        st.dataframe(q, width="stretch", hide_index=True, height=440)
        st.caption("Cleaning (EDA.ipynb): 11 rows with blank Total Charges removed (7,043 → 7,032); ID, location and "
                   "leakage columns (Churn Label, Churn Score, CLTV, Churn Reason) dropped.")

# =========================================================================== MODEL
elif page.endswith("Model Performance"):
    header("Model performance", "Gradient Boosting classifier evaluated on a held-out 20% test set (stratified, seed 42).")
    if not METRICS:
        st.warning("model_metrics.json not found – run `python train_model.py`."); st.stop()
    M = METRICS
    c = st.columns(5)
    for col, (k, lab, note) in zip(c, [("accuracy", "Accuracy", "correct predictions"), ("precision", "Precision", "of predicted churners"),
                                       ("recall", "Recall", "of actual churners found"), ("f1", "F1 score", "precision/recall balance"),
                                       ("roc_auc", "ROC-AUC", "ranking quality")]):
        kpi(col, lab, f"{M[k]:.1%}" if k != "roc_auc" else f"{M[k]:.3f}", note)
    st.markdown("")
    a, b = st.columns(2)
    with a:
        cm = np.array(M["confusion_matrix"])
        fig = px.imshow(cm, text_auto=True, color_continuous_scale=[[0, "#EEF2FF"], [1, PRIMARY]],
                        x=["Predicted: Stay", "Predicted: Churn"], y=["Actual: Stay", "Actual: Churn"],
                        title="Confusion matrix")
        fig.update_traces(textfont_size=20); fig.update_coloraxes(showscale=False)
        st.plotly_chart(style_fig(fig, 380, False), width="stretch")
    with b:
        roc = go.Figure()
        roc.add_trace(go.Scatter(x=M["roc_curve"]["fpr"], y=M["roc_curve"]["tpr"], mode="lines", fill="tozeroy",
                                 line=dict(color=PRIMARY, width=3), fillcolor="rgba(79,70,229,.12)",
                                 name=f"Model (AUC {M['roc_auc']:.3f})"))
        roc.add_trace(go.Scatter(x=[0, 1], y=[0, 1], mode="lines", line=dict(color=MUTED, dash="dash"), name="Random guess"))
        roc.update_layout(title="ROC curve", xaxis_title="False positive rate", yaxis_title="True positive rate")
        st.plotly_chart(style_fig(roc, 380), width="stretch")
    fi = pd.Series(M["feature_importance"]).head(12)[::-1]
    fi.index = [i.replace("_", ": ") for i in fi.index]
    fig = px.bar(x=fi.values, y=fi.index, orientation="h", title="Top 12 features by importance",
                 color=fi.values, color_continuous_scale=[[0, "#C7D2FE"], [1, PRIMARY]])
    fig.update_coloraxes(showscale=False); fig.update_xaxes(title="Importance"); fig.update_yaxes(title=None)
    st.plotly_chart(style_fig(fig, 420, False), width="stretch")
    tn, fp, fn, tp = np.array(M["confusion_matrix"]).ravel()
    st.markdown(f'<div class="card"><h4>Reading the results</h4><p class="muted">Out of {M["test_rows"]:,} test customers the '
                f'model was right {tn + tp:,} times. It found {tp} of {tp + fn} customers who actually churned '
                f'(recall {M["recall"]:.0%}) and {tp} of its {tp + fp} churn alerts were correct (precision {M["precision"]:.0%}). '
                f'Because churn is the minority class (≈27%), recall can be raised further by lowering the decision threshold '
                f'or using class weights, at the cost of more false alarms.</p></div>', unsafe_allow_html=True)

# =========================================================================== ABOUT
else:
    header("About the project", "Customer Churn Prediction – B.Tech Major Project")
    a, b = st.columns([1.4, 1])
    with a:
        st.markdown("""<div class="card"><h4>Problem</h4><p class="muted">Acquiring a new customer costs far more than keeping an
            existing one. This project predicts which telecom customers are likely to leave (churn) so the business can
            target them with retention offers.</p></div>
            <div class="card"><h4>Approach</h4><p class="muted">
            1. <b>Data</b> – IBM Telco Customer Churn dataset (7,043 customers, California).<br>
            2. <b>Cleaning</b> – removed 11 rows with blank Total Charges and dropped ID, location and leakage columns.<br>
            3. <b>EDA</b> – churn distribution, correlations and churn drivers.<br>
            4. <b>Modelling</b> – one-hot encoding, standard scaling and a Gradient Boosting classifier,
            evaluated on a stratified 80/20 split.<br>
            5. <b>Deployment</b> – this interactive Streamlit web app.</p></div>""", unsafe_allow_html=True)
    with b:
        st.markdown("""<div class="card"><h4>Tech stack</h4><p class="muted">
            🐍 Python · Pandas · NumPy<br>🤖 scikit-learn (Gradient Boosting)<br>📊 Plotly · Matplotlib · Seaborn<br>
            🌐 Streamlit</p></div>
            <div class="card"><h4>Features</h4><p class="muted">
            • Live churn-risk scoring with retention tips<br>• Batch scoring of CSV files<br>
            • Interactive churn insights<br>• Transparent model metrics</p></div>""", unsafe_allow_html=True)

st.markdown('<div class="footer">ChurnSense · Customer Churn Prediction · Built with Streamlit & scikit-learn</div>',
            unsafe_allow_html=True)
