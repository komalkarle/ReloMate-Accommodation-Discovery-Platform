import os
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Literal

load_dotenv()

app = FastAPI(title="ReloMate API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)

class Stay(BaseModel):
    id: int
    name: str
    area: str
    city: str = "Bengaluru"
    kind: Literal["PG", "Hostel", "Co-living"]
    monthly_rent: int
    rating: float
    amenities: list[str]

class VisitRequest(BaseModel):
    stay_id: int
    name: str = Field(min_length=2)
    phone: str = Field(min_length=8)

STAYS = [
    Stay(id=1, name="The Nest Co-Living", area="Koramangala", kind="Co-living", monthly_rent=14500, rating=4.8, amenities=["Women only", "Meals included"]),
    Stay(id=2, name="Maple House PG", area="Indiranagar", kind="PG", monthly_rent=11200, rating=4.6, amenities=["Any gender", "2 sharing"]),
    Stay(id=3, name="Sage Student Residence", area="BTM Layout", kind="Hostel", monthly_rent=8900, rating=4.7, amenities=["Students", "Wi-Fi"]),
    Stay(id=4, name="Bluebell Ladies PG", area="Viman Nagar", city="Pune", kind="PG", monthly_rent=12500, rating=4.8, amenities=["Women only", "Meals included"]),
    Stay(id=5, name="Campus Corner Hostel", area="Shivajinagar", city="Pune", kind="Hostel", monthly_rent=7800, rating=4.5, amenities=["Students", "3 sharing"]),
    Stay(id=6, name="Urban Hive Co-Living", area="Hinjawadi", city="Pune", kind="Co-living", monthly_rent=13900, rating=4.7, amenities=["Any gender", "Gym access"]),
    Stay(id=7, name="Sukhada Residency PG", area="Kothrud", city="Pune", kind="PG", monthly_rent=9800, rating=4.6, amenities=["2 sharing", "Wi-Fi"]),
]

@app.get("/health")
def health(): return {"status": "ok"}

@app.get("/api/stays", response_model=list[Stay])
def get_stays(city: str | None = None, max_rent: int | None = None):
    stays = STAYS
    if city: stays = [s for s in stays if city.lower() in s.city.lower()]
    if max_rent: stays = [s for s in stays if s.monthly_rent <= max_rent]
    return stays

@app.get("/api/nearby-stays")
async def nearby_stays(lat: float, lng: float):
    """Live TomTom POI discovery. Keep the API key on the server only."""
    api_key = os.getenv("TOMTOM_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="TomTom is not configured. Add TOMTOM_API_KEY to backend/.env.")
    params = {"key": api_key, "lat": lat, "lon": lng, "radius": 5000, "limit": 12, "countrySet": "IN"}
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.get("https://api.tomtom.com/search/2/poiSearch/hostel%20PG.json", params=params)
    if response.is_error:
        try:
            tomtom_message = response.json().get("detailedError", {}).get("description", response.text)
        except ValueError:
            tomtom_message = response.text
        raise HTTPException(status_code=502, detail=f"TomTom search error ({response.status_code}): {tomtom_message}")
    places = []
    for place in response.json().get("results", []):
        poi = place.get("poi", {})
        address = place.get("address", {})
        position = place.get("position", {})
        latitude, longitude = position.get("lat"), position.get("lon")
        map_query = f"{latitude},{longitude}" if latitude is not None else address.get("freeformAddress", "")
        places.append({"id": place.get("id"), "name": poi.get("name", "Stay"), "address": address.get("freeformAddress", "Address unavailable"), "rating": None, "reviewCount": None, "phone": poi.get("phone"), "mapsUrl": f"https://www.google.com/maps/search/?api=1&query={map_query}", "photo": None})
    return {"places": places}

@app.post("/api/visits", status_code=201)
def request_visit(request: VisitRequest):
    if not any(stay.id == request.stay_id for stay in STAYS):
        raise HTTPException(status_code=404, detail="Stay not found")
    return {"message": "Visit request received", "stay_id": request.stay_id}
