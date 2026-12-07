# ChurnSense – Customer Churn Prediction

An interactive machine-learning web app that predicts whether a telecom customer is likely to leave (churn),
explains the main churn drivers and suggests retention actions.

**Model:** Gradient Boosting Classifier (scikit-learn) · **Dataset:** IBM Telco Customer Churn (7,032 customers after cleaning)

| Metric (20% stratified test set) | Score |
|---|---|
| Accuracy | 79.9% |
| Precision (churn) | 64.4% |
| Recall (churn) | 54.5% |
| F1 score (churn) | 59.0% |
| ROC-AUC | 0.848 |

## Features
- **Overview** – KPIs, churn rate by contract, tenure, internet service and payment method, key insights
- **Predict Churn** – full 19-field customer form, churn-probability gauge, risk level, risk factors and retention tips
- **Batch Prediction** – upload a CSV, score every customer, download the results (template provided)
- **Data Explorer** – filter, view statistics, check data quality, download data
- **Model Performance** – metrics, confusion matrix, ROC curve and feature importance

## Project structure
```
app.py                      Streamlit web app
train_model.py              Re-trains the model (same steps as Model.ipynb) and writes the files below
customer_churn_model.pkl    Trained Gradient Boosting model
scaler.pkl                  StandardScaler fitted on the training data
feature_names.pkl           One-hot encoded feature order
model_metrics.json          Test-set metrics used by the Model Performance page
customer_churn_cleaned.csv  Cleaned dataset
EDA.ipynb / Model.ipynb     Exploration and modelling notebooks
.streamlit/config.toml      Theme
requirements.txt            Pinned dependencies
```

## Run locally
```bash
pip install -r requirements.txt
streamlit run app.py
```
If the model files ever fail to load (scikit-learn version change), run `python train_model.py` once.

## Deploy (Streamlit Community Cloud – free)
1. Push this folder to a public GitHub repository.
2. Go to https://share.streamlit.io → **Create app** → choose the repository, branch `main` and main file `app.py`.
3. In **Advanced settings** pick **Python 3.12** or newer, then **Deploy**.
