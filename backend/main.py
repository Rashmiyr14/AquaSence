
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func

import models
import schemas
from database import engine, get_db

# Create database tables
models.Base.metadata.create_all(bind=engine)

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
    return {
        "message": "Welcome to AquaSense Backend",
        "status": "Running"
    }


@app.get("/api/health")
def health():
    return {"status": "healthy"}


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
