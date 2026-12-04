
from sqlalchemy import (
    Column, Integer, String, Float,
    DateTime, Boolean, ForeignKey, Text
)
from sqlalchemy.orm import relationship
from datetime import datetime

from database import Base


class Building(Base):
    __tablename__ = "buildings"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    location = Column(String)
    created_at = Column(DateTime, default=datetime.utcnow)

    tanks = relationship("Tank", back_populates="building")
    consumption_records = relationship(
        "Consumption",
        back_populates="building"
    )


class Tank(Base):
    __tablename__ = "tanks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    capacity_liters = Column(Float, nullable=False)
    water_level_percentage = Column(Float, default=0.0)

    building_id = Column(Integer, ForeignKey("buildings.id"))

    building = relationship("Building", back_populates="tanks")


class Consumption(Base):
    __tablename__ = "consumption"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

    water_consumption_liters = Column(Float, nullable=False)
    water_supply_liters = Column(Float, default=0.0)
    temperature = Column(Float, nullable=True)

    building_id = Column(Integer, ForeignKey("buildings.id"))
    tank_id = Column(Integer, ForeignKey("tanks.id"), nullable=True)

    building = relationship(
        "Building",
        back_populates="consumption_records"
    )


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    message = Column(String, nullable=False)
    severity = Column(String, default="medium")
    is_resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    building_id = Column(Integer, ForeignKey("buildings.id"), nullable=True)
    tank_id = Column(Integer, ForeignKey("tanks.id"), nullable=True)


class IssueReport(Base):
    __tablename__ = "issue_reports"

    id = Column(Integer, primary_key=True, index=True)
    description = Column(Text, nullable=False)
    location_name = Column(String(200), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    photo_filename = Column(String(80), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(32), nullable=False, default="New", server_default="New")
    assigned_to = Column(String(120), nullable=True)
    staff_notes = Column(Text, nullable=True)
