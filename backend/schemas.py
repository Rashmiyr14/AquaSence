
from pydantic import BaseModel, ConfigDict
from datetime import datetime
from typing import Optional


class BuildingCreate(BaseModel):
    name: str
    location: Optional[str] = None


class BuildingResponse(BuildingCreate):
    id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class TankCreate(BaseModel):
    name: str
    capacity_liters: float
    water_level_percentage: float = 0
    building_id: int


class TankResponse(TankCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)


class ConsumptionCreate(BaseModel):
    water_consumption_liters: float
    water_supply_liters: float = 0
    temperature: Optional[float] = None
    building_id: int
    tank_id: Optional[int] = None


class ConsumptionResponse(ConsumptionCreate):
    id: int
    timestamp: datetime
    model_config = ConfigDict(from_attributes=True)


class AlertCreate(BaseModel):
    title: str
    message: str
    severity: str = "medium"
    building_id: Optional[int] = None
    tank_id: Optional[int] = None


class AlertResponse(AlertCreate):
    id: int
    is_resolved: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
