import streamlit as st
import pandas as pd
import numpy as np
import joblib

# Configure page
st.set_page_config(
    page_title="Customer Churn Prediction",
    page_icon="💹",
    layout="wide"
)

# Load model
model = joblib.load("customer_churn_model.pkl")
scaler = joblib.load("scaler.pkl")
feature_names = joblib.load("feature_names.pkl")

# Load dataset
df = pd.read_csv("customer_churn_cleaned.csv")
# ==========================
# Sidebar
# ==========================

st.sidebar.title("Navigation")

page = st.sidebar.radio(
    "Go to",
    [
        "Home",
        "Dataset",
        "Prediction"
    ]
)

# ==========================
# HOME PAGE
# ==========================

if page == "Home":

    st.title("💹 Customer Churn Prediction Dashboard")

    st.write("""
    Welcome to the Customer Churn Prediction Dashboard.

    This project predicts whether a telecom customer is likely to leave the company based on customer information.
    """)

    st.markdown("---")

    col1, col2, col3 = st.columns(3)

    col1.metric("Total Customers", len(df))

    col2.metric(
        "Churn Customers",
        df["Churn Value"].sum()
    )

    col3.metric(
        "Retention Customers",
        len(df) - df["Churn Value"].sum()
    )
# ==========================
# DATASET PAGE
# ==========================

elif page == "Dataset":

    st.title("📁 Dataset Explorer")

    st.write("Explore the cleaned customer churn dataset.")

    st.markdown("---")

    # Show dataset
    st.subheader("Dataset Preview")
    st.dataframe(df)

    st.markdown("---")

    # Shape
    st.subheader("Dataset Shape")

    col1, col2 = st.columns(2)

    col1.metric("Rows", df.shape[0])
    col2.metric("Columns", df.shape[1])

    st.markdown("---")

    # Column Information
    st.subheader("Column Names")

    st.write(df.columns.tolist())

    st.markdown("---")

    # Data Types
    st.subheader("Data Types")

    st.dataframe(df.dtypes.astype(str))

    st.markdown("---")

    # Missing Values
    st.subheader("Missing Values")

    st.dataframe(df.isnull().sum())

    st.markdown("---")

    # Statistical Summary
    st.subheader("Statistical Summary")

    st.dataframe(df.describe())
# ==========================
# PREDICTION PAGE
# ==========================

elif page == "Prediction":

    st.title("🤖 Customer Churn Prediction")

    col1, col2 = st.columns(2)
    

with col1:

    gender = st.selectbox(
        "Gender",
        ["Female", "Male"]
    )

    senior = st.selectbox(
        "Senior Citizen",
        ["No", "Yes"]
    )

    partner = st.selectbox(
        "Partner",
        ["No", "Yes"]
    )

    dependents = st.selectbox(
        "Dependents",
        ["No", "Yes"]
    )

    tenure = st.number_input(
        "Tenure Months",
        min_value=0,
        max_value=72,
        value=12
    )

with col2:

    monthly = st.number_input(
        "Monthly Charges",
        min_value=0.0,
        value=70.0
    )

    total = st.number_input(
        "Total Charges",
        min_value=0.0,
        value=850.0
    )

    contract = st.selectbox(
        "Contract",
        [
            "Month-to-month",
            "One year",
            "Two year"
        ]
    )

    internet = st.selectbox(
        "Internet Service",
        [
            "DSL",
            "Fiber optic",
            "No"
        ]
    )

    payment = st.selectbox(
        "Payment Method",
        [
            "Electronic check",
            "Mailed check",
            "Bank transfer (automatic)",
            "Credit card (automatic)"
        ]
    )
    st.markdown("---")

    predict = st.button("🔮 Predict Churn")
if predict:

    # Create all features with default value 0
    input_data = {feature: 0 for feature in feature_names}

    # Numerical Features
    input_data["Tenure Months"] = tenure
    input_data["Monthly Charges"] = monthly
    input_data["Total Charges"] = total
        # Gender
    if gender == "Male":
        input_data["Gender_Male"] = 1

    # Senior Citizen
    if senior == "Yes":
        input_data["Senior Citizen_Yes"] = 1

    # Partner
    if partner == "Yes":
        input_data["Partner_Yes"] = 1

    # Dependents
    if dependents == "Yes":
        input_data["Dependents_Yes"] = 1
        # Phone Service
    input_data["Phone Service_Yes"] = 1

    # Multiple Lines
    input_data["Multiple Lines_Yes"] = 0
    input_data["Multiple Lines_No phone service"] = 0

    # Internet Service
    if internet == "Fiber optic":
        input_data["Internet Service_Fiber optic"] = 1
    elif internet == "No":
        input_data["Internet Service_No"] = 1

    # Services depending on Internet
    if internet == "No":
        input_data["Online Security_No internet service"] = 1
        input_data["Online Backup_No internet service"] = 1
        input_data["Device Protection_No internet service"] = 1
        input_data["Tech Support_No internet service"] = 1
        input_data["Streaming TV_No internet service"] = 1
        input_data["Streaming Movies_No internet service"] = 1
            # Contract
    if contract == "One year":
        input_data["Contract_One year"] = 1

    elif contract == "Two year":
        input_data["Contract_Two year"] = 1
        # Payment Method
    if payment == "Credit card (automatic)":
        input_data["Payment Method_Credit card (automatic)"] = 1

    elif payment == "Electronic check":
        input_data["Payment Method_Electronic check"] = 1

    elif payment == "Mailed check":
        input_data["Payment Method_Mailed check"] = 1
    input_df = pd.DataFrame([input_data])
    # Arrange columns in the same order as training
    input_df = input_df[feature_names]
    # Scale the input
    input_scaled = scaler.transform(input_df)
    prediction = model.predict(input_scaled)[0]
    probability = model.predict_proba(input_scaled)[0][1]
    st.markdown("---")

    st.subheader("Prediction Result")

    if prediction == 1:
        st.error("❌ This customer is likely to Churn.")
    else:
        st.success("✅ This customer is likely to Stay.")

    st.write(f"### Churn Probability: {probability:.2%}")
    st.write(input_df)

