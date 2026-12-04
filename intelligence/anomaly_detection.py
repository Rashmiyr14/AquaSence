
import pandas as pd
from pathlib import Path

REQUIRED_COLUMNS = [
    "record_id",
    "timestamp",
    "interval_minutes",
    "building_id",
    "building_name",
    "tank_id",
    "tank_capacity_liters",
    "start_level_percentage",
    "end_level_percentage",
    "water_supply_liters",
    "water_consumption_liters",
    "occupancy_count",
    "water_source",
    "data_source"
]


def load_water_data(file_path=None):
    """Load and validate the shared AquaSense CSV."""

    if file_path is None:
        root = Path(__file__).resolve().parent.parent
        file_path = root / "data" / "campus_water_data.csv"

    df = pd.read_csv(file_path)

    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]

    if missing:
        raise ValueError(f"Missing CSV columns: {missing}")

    df["timestamp"] = pd.to_datetime(
        df["timestamp"], errors="coerce"
    )

    numeric_columns = [
        "interval_minutes",
        "tank_capacity_liters",
        "start_level_percentage",
        "end_level_percentage",
        "water_supply_liters",
        "water_consumption_liters",
        "occupancy_count"
    ]

    for col in numeric_columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    if df["timestamp"].isna().any():
        raise ValueError("Invalid timestamp in CSV.")

    if df[numeric_columns].isna().any().any():
        raise ValueError("Missing or invalid numeric measurements.")

    if (df["tank_capacity_liters"] <= 0).any():
        raise ValueError("Tank capacity must be positive.")

    if (df["interval_minutes"] <= 0).any():
        raise ValueError("Interval must be positive.")

    for col in ["start_level_percentage", "end_level_percentage"]:
        if not df[col].between(0, 100).all():
            raise ValueError(f"{col} must be between 0 and 100.")

    for col in ["water_supply_liters", "water_consumption_liters",
                "occupancy_count"]:
        if (df[col] < 0).any():
            raise ValueError(f"{col} cannot be negative.")

    if df[["building_id", "tank_id", "building_name"]].isna().any().any():
        raise ValueError("Building and tank identifiers cannot be empty.")

    return df.sort_values(
        ["building_id", "tank_id", "timestamp"]
    ).reset_index(drop=True)


def analyse_water_balance(df, tolerance_liters=50):
    """Compare expected tank volume with observed ending volume."""

    results = []

    for _, row in df.iterrows():

        capacity = row["tank_capacity_liters"]

        start_volume = (
            capacity * row["start_level_percentage"] / 100
        )

        observed_end = (
            capacity * row["end_level_percentage"] / 100
        )

        expected_end = (
            start_volume
            + row["water_supply_liters"]
            - row["water_consumption_liters"]
        )

        unexplained_difference = expected_end - observed_end

        if expected_end < 0 or expected_end > capacity:
            status = "CHECK_DATA_OR_WATER_RECORDS"

        elif unexplained_difference > tolerance_liters:
            status = "INVESTIGATE_POSSIBLE_WATER_LOSS"

        elif unexplained_difference < -tolerance_liters:
            status = "CHECK_UNRECORDED_SUPPLY_OR_READINGS"

        else:
            status = "NORMAL"

        results.append({
            "record_id": row["record_id"],
            "building_id": row["building_id"],
            "building_name": row["building_name"],
            "tank_id": row["tank_id"],
            "available_water_liters": round(observed_end, 2),
            "tank_level_percentage": row["end_level_percentage"],
            "expected_end_liters": round(expected_end, 2),
            "unexplained_difference_liters": round(
                unexplained_difference, 2
            ),
            "water_balance_status": status
        })

    return pd.DataFrame(results)


def detect_consumption_anomalies(df, threshold_percent=30,
                                 minimum_history=3):
    """Compare consumption with previous readings for each building."""

    results = []

    for building_id, group in df.groupby("building_id"):

        group = group.sort_values("timestamp")

        previous_values = []

        for _, row in group.iterrows():

            current = row["water_consumption_liters"]

            if len(previous_values) < minimum_history:

                baseline = (
                    sum(previous_values) / len(previous_values)
                    if previous_values else None
                )

                status = "INSUFFICIENT_HISTORY"
                change = None

            else:

                baseline = sum(previous_values) / len(previous_values)

                change = (
                    (current - baseline) / baseline * 100
                    if baseline > 0 else None
                )

                if change is None:
                    status = "INSUFFICIENT_BASELINE"

                elif change > threshold_percent:
                    status = "HIGH_CONSUMPTION"

                else:
                    status = "NORMAL"

            results.append({
                "record_id": row["record_id"],
                "building_id": building_id,
                "building_name": row["building_name"],
                "timestamp": row["timestamp"],
                "current_consumption_liters": current,
                "historical_average_liters": (
                    round(baseline, 2)
                    if baseline is not None else None
                ),
                "change_percent": (
                    round(change, 2)
                    if change is not None else None
                ),
                "consumption_status": status
            })

            previous_values.append(current)

    return pd.DataFrame(results)


def get_latest_tank_status(df):

    latest = (
        df.sort_values("timestamp")
        .groupby(["building_id", "tank_id"])
        .tail(1)
    )

    results = []

    for _, row in latest.iterrows():

        level = row["end_level_percentage"]

        if level < 20:
            status = "CRITICAL"

        elif level <= 30:
            status = "LOW"

        else:
            status = "NORMAL"

        available = (
            row["tank_capacity_liters"] * level / 100
        )

        results.append({
            "building_id": row["building_id"],
            "building_name": row["building_name"],
            "tank_id": row["tank_id"],
            "tank_level_percentage": level,
            "available_water_liters": round(available, 2),
            "tank_status": status
        })

    return pd.DataFrame(results)


def run_anomaly_detection(file_path=None):

    df = load_water_data(file_path)

    balance = analyse_water_balance(df)

    consumption = detect_consumption_anomalies(df)

    tank_status = get_latest_tank_status(df)

    return balance, consumption, tank_status


if __name__ == "__main__":

    print("\nAQUASENSE - ANOMALY DETECTION")

    balance, consumption, tank_status = run_anomaly_detection()

    print("\n--- WATER BALANCE ANALYSIS ---")
    print(balance.to_string(index=False))

    print("\n--- CONSUMPTION ANOMALIES ---")
    print(consumption.to_string(index=False))

    print("\n--- LATEST TANK STATUS ---")
    print(tank_status.to_string(index=False))
