
import json
import math
import sys
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, Depends, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from sqlalchemy import func, inspect, text

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
ISSUE_PHOTO_DIR = BACKEND_DIR / "uploads" / "issue-reports"
MAX_ISSUE_PHOTO_BYTES = 5 * 1024 * 1024

import models
import schemas
from database import engine, get_db
from intelligence.recommendations import run_recommendation_engine

# Create database tables
models.Base.metadata.create_all(bind=engine)


def migrate_issue_report_review_fields(database_engine=engine):
    columns = {
        column["name"]
        for column in inspect(database_engine).get_columns("issue_reports")
    }
    new_columns = {
        "status": "VARCHAR(32) NOT NULL DEFAULT 'New'",
        "assigned_to": "VARCHAR(120)",
        "staff_notes": "TEXT",
    }
    with database_engine.begin() as connection:
        for column_name, column_definition in new_columns.items():
            if column_name not in columns:
                connection.execute(text(
                    f"ALTER TABLE issue_reports ADD COLUMN "
                    f"{column_name} {column_definition}"
                ))


# create_all does not add fields to existing tables.
migrate_issue_report_review_fields()

app = FastAPI(
    title="AquaSense API",
    description="Campus Water Management Backend",
    version="1.0.0"
)

# Allow the React frontend to connect later
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)

    return {
        "message": "AquaSense API is running. Build the frontend to serve the dashboard here.",
        "status": "Running",
    }


@app.get("/api/health")
def health():
    return {"status": "healthy"}


@app.get("/api/intelligence")
def get_intelligence_results():
    """Run the three analytics modules against the shared sample dataset."""
    results = run_recommendation_engine()

    def dataframe_records(frame):
        return json.loads(frame.to_json(orient="records", date_format="iso"))

    return {
        "summary": results["summary"],
        "daily_usage": dataframe_records(results["daily_usage"]),
        "balance_analysis": dataframe_records(results["balance_analysis"]),
        "consumption_analysis": dataframe_records(
            results["consumption_analysis"]
        ),
        "tank_status": dataframe_records(results["tank_status"]),
        "forecasts": dataframe_records(results["forecasts"]),
        "shortage_analysis": dataframe_records(
            results["shortage_analysis"]
        ),
        "recommendations": results["recommendations"],
    }


def serialize_issue_report(report):
    return {
        "id": report.id,
        "description": report.description,
        "location_name": report.location_name,
        "latitude": report.latitude,
        "longitude": report.longitude,
        "photo_url": f"/api/issue-reports/{report.id}/photo",
        "created_at": report.created_at,
        "status": report.status,
        "assigned_to": report.assigned_to,
        "staff_notes": report.staff_notes,
    }


@app.get("/api/issue-reports", response_model=list[schemas.IssueReportResponse])
def get_issue_reports(db: Session = Depends(get_db)):
    reports = (
        db.query(models.IssueReport)
        .order_by(models.IssueReport.created_at.desc())
        .limit(100)
        .all()
    )
    return [serialize_issue_report(report) for report in reports]


@app.patch(
    "/api/issue-reports/{report_id}",
    response_model=schemas.IssueReportResponse,
)
def update_issue_report(
    report_id: int,
    data: schemas.IssueReportUpdate,
    db: Session = Depends(get_db),
):
    report = (
        db.query(models.IssueReport)
        .filter(models.IssueReport.id == report_id)
        .first()
    )
    if report is None:
        raise HTTPException(404, "Issue report not found.")

    updates = data.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(422, "Provide at least one review field to update.")
    if "status" in updates and updates["status"] is None:
        raise HTTPException(422, "Report status cannot be empty.")

    for field in ("assigned_to", "staff_notes"):
        if field in updates and updates[field] is not None:
            updates[field] = updates[field].strip() or None

    for field, value in updates.items():
        setattr(report, field, value)

    try:
        db.commit()
        db.refresh(report)
    except SQLAlchemyError:
        db.rollback()
        raise

    return serialize_issue_report(report)


@app.post("/api/issue-reports", response_model=schemas.IssueReportResponse)
async def create_issue_report(
    description: str = Form(..., min_length=5, max_length=1500),
    location_name: str | None = Form(default=None, max_length=200),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if not description.strip():
        raise HTTPException(422, "Describe the issue before submitting.")

    if (latitude is None) != (longitude is None):
        raise HTTPException(422, "Latitude and longitude must be provided together.")

    if latitude is not None and (
        not math.isfinite(latitude)
        or not math.isfinite(longitude)
        or not -90 <= latitude <= 90
        or not -180 <= longitude <= 180
    ):
        raise HTTPException(422, "Location coordinates are invalid.")

    contents = await photo.read(MAX_ISSUE_PHOTO_BYTES + 1)
    if len(contents) > MAX_ISSUE_PHOTO_BYTES:
        raise HTTPException(413, "Photo must be 5 MB or smaller.")

    if contents.startswith(b"\xff\xd8\xff"):
        extension = ".jpg"
    elif contents.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = ".png"
    elif (
        len(contents) >= 12
        and contents[:4] == b"RIFF"
        and contents[8:12] == b"WEBP"
    ):
        extension = ".webp"
    else:
        raise HTTPException(415, "Upload a valid JPEG, PNG, or WebP photo.")

    filename = f"{uuid4().hex}{extension}"
    ISSUE_PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    photo_path = ISSUE_PHOTO_DIR / filename
    photo_path.write_bytes(contents)

    report = models.IssueReport(
        description=description.strip(),
        location_name=(location_name or "").strip() or None,
        latitude=latitude,
        longitude=longitude,
        photo_filename=filename,
    )
    db.add(report)
    try:
        db.commit()
        db.refresh(report)
    except SQLAlchemyError:
        db.rollback()
        photo_path.unlink(missing_ok=True)
        raise

    return serialize_issue_report(report)


@app.get("/api/issue-reports/{report_id}/photo")
def get_issue_report_photo(report_id: int, db: Session = Depends(get_db)):
    report = (
        db.query(models.IssueReport)
        .filter(models.IssueReport.id == report_id)
        .first()
    )
    if report is None:
        raise HTTPException(404, "Issue report not found.")

    photo_path = ISSUE_PHOTO_DIR / report.photo_filename
    if not photo_path.is_file():
        raise HTTPException(404, "Issue report photo is unavailable.")

    return FileResponse(photo_path)


# BUILDING APIs

@app.post("/api/buildings", response_model=schemas.BuildingResponse)
def create_building(data: schemas.BuildingCreate,
                    db: Session = Depends(get_db)):

    building = models.Building(**data.model_dump())
    db.add(building)
    db.commit()
    db.refresh(building)

    return building


@app.get("/api/buildings")
def get_buildings(db: Session = Depends(get_db)):
    return db.query(models.Building).all()


# TANK APIs

@app.post("/api/tanks", response_model=schemas.TankResponse)
def create_tank(data: schemas.TankCreate,
                db: Session = Depends(get_db)):

    if data.capacity_liters <= 0:
        raise HTTPException(400, "Tank capacity must be positive")

    if not 0 <= data.water_level_percentage <= 100:
        raise HTTPException(400, "Water level must be between 0 and 100")

    building = db.query(models.Building).filter(
        models.Building.id == data.building_id
    ).first()

    if not building:
        raise HTTPException(404, "Building not found")

    tank = models.Tank(**data.model_dump())
    db.add(tank)
    db.commit()
    db.refresh(tank)

    return tank


@app.get("/api/tanks")
def get_tanks(db: Session = Depends(get_db)):
    return db.query(models.Tank).all()


@app.put("/api/tanks/{tank_id}/level")
def update_tank_level(tank_id: int, level: float,
                      db: Session = Depends(get_db)):

    tank = db.query(models.Tank).filter(
        models.Tank.id == tank_id
    ).first()

    if not tank:
        raise HTTPException(404, "Tank not found")

    if not 0 <= level <= 100:
        raise HTTPException(400, "Level must be between 0 and 100")

    tank.water_level_percentage = level
    db.commit()

    return {"message": "Tank level updated", "level": level}


# WATER CONSUMPTION APIs

@app.post("/api/consumption",
          response_model=schemas.ConsumptionResponse)
def add_consumption(data: schemas.ConsumptionCreate,
                    db: Session = Depends(get_db)):

    building = db.query(models.Building).filter(
        models.Building.id == data.building_id
    ).first()

    if not building:
        raise HTTPException(404, "Building not found")

    if data.water_consumption_liters < 0 or data.water_supply_liters < 0:
        raise HTTPException(400, "Water values cannot be negative")

    record = models.Consumption(**data.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)

    return record


@app.get("/api/consumption")
def get_consumption(db: Session = Depends(get_db)):
    return db.query(models.Consumption).order_by(
        models.Consumption.timestamp.desc()
    ).all()


# DASHBOARD API

@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)):

    total_buildings = db.query(models.Building).count()
    total_tanks = db.query(models.Tank).count()

    total_consumption = db.query(
        func.coalesce(
            func.sum(models.Consumption.water_consumption_liters), 0
        )
    ).scalar()

    total_supply = db.query(
        func.coalesce(
            func.sum(models.Consumption.water_supply_liters), 0
        )
    ).scalar()

    average_level = db.query(
        func.coalesce(
            func.avg(models.Tank.water_level_percentage), 0
        )
    ).scalar()

    active_alerts = db.query(models.Alert).filter(
        models.Alert.is_resolved == False
    ).count()

    return {
        "total_buildings": total_buildings,
        "total_tanks": total_tanks,
        "total_consumption_liters": total_consumption,
        "total_supply_liters": total_supply,
        "average_tank_level_percentage": round(average_level, 2),
        "active_alerts": active_alerts
    }


# ALERT APIs

@app.post("/api/alerts", response_model=schemas.AlertResponse)
def create_alert(data: schemas.AlertCreate,
                 db: Session = Depends(get_db)):

    alert = models.Alert(**data.model_dump())
    db.add(alert)
    db.commit()
    db.refresh(alert)

    return alert


@app.get("/api/alerts")
def get_alerts(db: Session = Depends(get_db)):
    return db.query(models.Alert).order_by(
        models.Alert.created_at.desc()
    ).all()


@app.put("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)):

    alert = db.query(models.Alert).filter(
        models.Alert.id == alert_id
    ).first()

    if not alert:
        raise HTTPException(404, "Alert not found")

    alert.is_resolved = True
    db.commit()

    return {"message": "Alert resolved successfully"}


if FRONTEND_DIST.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=FRONTEND_DIST, html=True),
        name="frontend",
    )
