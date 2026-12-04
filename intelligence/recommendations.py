
from intelligence.anomaly_detection import (
    analyse_water_balance,
    detect_consumption_anomalies,
    get_latest_tank_status,
    load_water_data,
)
from intelligence.forecasting import (
    calculate_daily_usage,
    estimate_water_shortage,
    forecast_building_demand,
)


def generate_recommendations(
    balance,
    consumption,
    tank_status,
    shortages
):

    alerts = []

    # 1. Water balance alerts
    for _, row in balance.iterrows():

        status = row["water_balance_status"]

        if status == "INVESTIGATE_POSSIBLE_WATER_LOSS":

            alerts.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "category": "WATER_BALANCE",
                "severity": "HIGH",
                "finding": (
                    f"Possible unexplained water loss of "
                    f"{row['unexplained_difference_liters']} litres"
                ),
                "recommended_action":
                    "Inspect tank readings, pipelines and unrecorded usage."
            })

        elif status in [
            "CHECK_UNRECORDED_SUPPLY_OR_READINGS",
            "CHECK_DATA_OR_WATER_RECORDS"
        ]:

            alerts.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "category": "DATA_VALIDATION",
                "severity": "MEDIUM",
                "finding": status,
                "recommended_action":
                    "Verify tank readings, supply records and consumption entries."
            })

    # 2. Unusual consumption alerts
    for _, row in consumption.iterrows():

        if row["consumption_status"] == "HIGH_CONSUMPTION":

            alerts.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "category": "CONSUMPTION",
                "severity": "MEDIUM",
                "finding": (
                    f"Consumption increased by "
                    f"{row['change_percent']}% compared with historical average."
                ),
                "recommended_action":
                    "Investigate unusual demand, occupancy changes and possible wastage."
            })

    # 3. Tank level alerts
    for _, row in tank_status.iterrows():

        if row["tank_status"] == "CRITICAL":

            severity = "HIGH"

        elif row["tank_status"] == "LOW":

            severity = "MEDIUM"

        else:
            continue

        alerts.append({
            "building_id": row["building_id"],
            "building_name": row["building_name"],
            "category": "TANK_LEVEL",
            "severity": severity,
            "finding": (
                f"Tank level is {row['tank_level_percentage']}%."
            ),
            "recommended_action":
                "Check incoming supply and arrange replenishment."
        })

    # 4. Potential shortage alerts
    for _, row in shortages.iterrows():

        if row["shortage_status"] == "POTENTIAL_SHORTAGE":

            alerts.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "category": "SHORTAGE",
                "severity": "HIGH",
                "finding": (
                    f"Estimated water deficit: "
                    f"{row['estimated_deficit_liters']} litres."
                ),
                "recommended_action":
                    "Review the water supply schedule and arrange additional supply."
            })

    # 5. No alert condition
    if not alerts:

        alerts.append({
            "building_id": "CAMPUS",
            "building_name": "Campus",
            "category": "SYSTEM_STATUS",
            "severity": "INFO",
            "finding": "No actionable alerts generated.",
            "recommended_action":
                "Continue regular monitoring."
        })

    return alerts


def run_recommendation_engine(file_path=None):

    df = load_water_data(file_path)

    balance = analyse_water_balance(df)
    consumption = detect_consumption_anomalies(df)
    tank_status = get_latest_tank_status(df)
    forecasts = forecast_building_demand(df)
    shortages = estimate_water_shortage(df, forecasts)

    recommendations = generate_recommendations(
        balance,
        consumption,
        tank_status,
        shortages
    )

    return {
        "summary": {
            "record_count": int(len(df)),
            "total_buildings": int(df["building_id"].nunique()),
            "total_tanks": int(df["tank_id"].nunique()),
            "total_consumption_liters": round(
                float(df["water_consumption_liters"].sum()), 2
            ),
            "total_supply_liters": round(
                float(df["water_supply_liters"].sum()), 2
            ),
            "available_water_liters": round(
                float(tank_status["available_water_liters"].sum()), 2
            ),
        },
        "daily_usage": calculate_daily_usage(df),
        "balance_analysis": balance,
        "consumption_analysis": consumption,
        "tank_status": tank_status,
        "forecasts": forecasts,
        "shortage_analysis": shortages,
        "recommendations": recommendations
    }


if __name__ == "__main__":

    print("\nAQUASENSE - RECOMMENDATION ENGINE")

    results = run_recommendation_engine()

    print("\n--- CAMPUS RECOMMENDATIONS ---")

    for alert in results["recommendations"]:

        print("\nBuilding:", alert["building_name"])
        print("Category:", alert["category"])
        print("Severity:", alert["severity"])
        print("Finding:", alert["finding"])
        print("Action:", alert["recommended_action"])

    print("\nRecommendation engine completed.")
