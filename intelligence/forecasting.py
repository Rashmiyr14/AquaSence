
import pandas as pd
from pathlib import Path

from intelligence.anomaly_detection import load_water_data


def calculate_daily_usage(df):

    df = df.copy()

    df["date"] = df["timestamp"].dt.date

    daily = (
        df.groupby(["building_id", "building_name", "date"])
        .agg(
            daily_consumption_liters=(
                "water_consumption_liters", "sum"
            ),
            daily_supply_liters=(
                "water_supply_liters", "sum"
            )
        )
        .reset_index()
    )

    return daily


def forecast_building_demand(df, history_days=3):

    daily = calculate_daily_usage(df)

    results = []

    for (building_id, building_name), group in daily.groupby(
        ["building_id", "building_name"]
    ):

        group = group.sort_values("date")
        recent = group.tail(history_days)

        if len(recent) < history_days:

            results.append({
                "building_id": building_id,
                "building_name": building_name,
                "historical_days": len(recent),
                "forecast_status": "INSUFFICIENT_HISTORY",
                "predicted_daily_demand_liters": None,
                "predicted_daily_supply_liters": None
            })

            continue

        predicted_demand = recent[
            "daily_consumption_liters"
        ].mean()

        predicted_supply = recent[
            "daily_supply_liters"
        ].mean()

        results.append({
            "building_id": building_id,
            "building_name": building_name,
            "historical_days": len(recent),
            "forecast_status": "AVAILABLE",
            "predicted_daily_demand_liters": round(
                predicted_demand, 2
            ),
            "predicted_daily_supply_liters": round(
                predicted_supply, 2
            )
        })

    return pd.DataFrame(results)


def estimate_water_shortage(df, forecasts):

    latest = (
        df.sort_values("timestamp")
        .groupby(["building_id", "tank_id"])
        .tail(1)
    )

    results = []

    for _, row in latest.iterrows():

        available = (
            row["tank_capacity_liters"]
            * row["end_level_percentage"] / 100
        )

        forecast = forecasts[
            forecasts["building_id"] == row["building_id"]
        ]

        if forecast.empty:
            continue

        f = forecast.iloc[0]

        if f["forecast_status"] != "AVAILABLE":

            results.append({
                "building_id": row["building_id"],
                "building_name": row["building_name"],
                "available_water_liters": round(available, 2),
                "shortage_status": "INSUFFICIENT_HISTORY",
                "estimated_deficit_liters": None,
                "estimated_days_remaining": None
            })

            continue

        demand = f["predicted_daily_demand_liters"]
        supply = f["predicted_daily_supply_liters"]

        net_demand = demand - supply

        projected_water = available + supply

        deficit = max(0, demand - projected_water)

        if net_demand > 0:
            days_remaining = available / net_demand
        else:
            days_remaining = None

        if deficit > 0:
            status = "POTENTIAL_SHORTAGE"
        else:
            status = "SUFFICIENT_FOR_NEXT_DAY"

        results.append({
            "building_id": row["building_id"],
            "building_name": row["building_name"],
            "available_water_liters": round(available, 2),
            "predicted_daily_demand_liters": round(demand, 2),
            "predicted_daily_supply_liters": round(supply, 2),
            "projected_water_liters": round(projected_water, 2),
            "net_daily_demand_liters": round(net_demand, 2),
            "estimated_deficit_liters": round(deficit, 2),
            "estimated_days_remaining": (
                round(days_remaining, 2)
                if days_remaining is not None else None
            ),
            "shortage_status": status
        })

    return pd.DataFrame(results)


def run_forecasting(file_path=None, history_days=3):

    df = load_water_data(file_path)

    forecasts = forecast_building_demand(
        df, history_days
    )

    shortages = estimate_water_shortage(
        df, forecasts
    )

    return forecasts, shortages


if __name__ == "__main__":

    print("\nAQUASENSE - WATER FORECASTING")

    forecasts, shortages = run_forecasting()

    print("\n--- DAILY DEMAND FORECAST ---")
    print(forecasts.to_string(index=False))

    print("\n--- WATER SHORTAGE ESTIMATION ---")
    print(shortages.to_string(index=False))
