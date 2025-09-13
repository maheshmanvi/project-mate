from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
from passlib.context import CryptContext
import jwt
from bson import ObjectId
from enum import Enum

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
SECRET_KEY = "your-secret-key-change-in-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30 * 24 * 60  # 30 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Create the main app without a prefix
app = FastAPI(title="Project Management API", version="1.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Enums
class UserRole(str, Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    DEVELOPER = "developer"
    TESTER = "tester"

class TaskStatus(str, Enum):
    NOT_STARTED = "Not Started"
    IN_PROGRESS = "In Progress"
    COMPLETED = "Completed"
    ON_HOLD = "On Hold"
    DISCONTINUED = "Discontinued"
    STOPPED = "Stopped"
    INCOMPLETE = "Incomplete"

class TaskArea(str, Enum):
    BACKEND = "backend"
    FRONTEND = "frontend"
    BOTH = "both"

class ProjectAccess(str, Enum):
    READ_ONLY = "read-only"
    EDITOR = "editor"
    ADMIN = "admin"

# Database Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: EmailStr
    contact_info: Optional[str] = None
    role: UserRole
    hashed_password: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    contact_info: Optional[str] = None
    role: UserRole
    password: str

class UserResponse(BaseModel):
    id: str
    username: str
    email: str
    contact_info: Optional[str] = None
    role: UserRole
    created_at: datetime
    updated_at: datetime

class UserLogin(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class ProjectMember(BaseModel):
    user_id: str
    username: str
    access_level: ProjectAccess

class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: Optional[str] = None
    creator_id: str
    creator_username: str
    members: List[ProjectMember] = []
    backup_email: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    backup_email: Optional[str] = None

class ProjectResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    creator_id: str
    creator_username: str
    members: List[ProjectMember] = []
    backup_email: Optional[str] = None
    task_count: int = 0
    completed_tasks: int = 0
    pending_tasks: int = 0
    created_at: datetime
    updated_at: datetime

class TaskAttachment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    filename: str
    file_type: str
    file_data: str  # base64 or file path
    uploaded_at: datetime = Field(default_factory=datetime.utcnow)

class SubTask(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: Optional[str] = None
    status: TaskStatus = TaskStatus.NOT_STARTED
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class Task(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    serial_number: int
    name: str
    description: Optional[str] = None
    area: TaskArea
    assigned_to: Optional[str] = None  # user_id
    assigned_username: Optional[str] = None
    status: TaskStatus = TaskStatus.NOT_STARTED
    attachments: List[TaskAttachment] = []
    notes: Optional[str] = None
    references: Optional[str] = None
    subtasks: List[SubTask] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class TaskCreate(BaseModel):
    name: str
    description: Optional[str] = None
    area: TaskArea
    assigned_to: Optional[str] = None
    status: TaskStatus = TaskStatus.NOT_STARTED
    notes: Optional[str] = None
    references: Optional[str] = None

class TaskUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    area: Optional[TaskArea] = None
    assigned_to: Optional[str] = None
    status: Optional[TaskStatus] = None
    notes: Optional[str] = None
    references: Optional[str] = None

# Helper functions
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception
    
    user = await db.users.find_one({"username": username})
    if user is None:
        raise credentials_exception
    return User(**user)

# API Routes

# Authentication Routes
@api_router.post("/auth/register", response_model=UserResponse)
async def register(user_data: UserCreate):
    # Check if user already exists
    existing_user = await db.users.find_one({"$or": [{"username": user_data.username}, {"email": user_data.email}]})
    if existing_user:
        raise HTTPException(status_code=400, detail="Username or email already registered")
    
    # Hash password and create user
    hashed_password = get_password_hash(user_data.password)
    user_dict = user_data.dict()
    del user_dict["password"]
    user_dict["hashed_password"] = hashed_password
    
    user = User(**user_dict)
    await db.users.insert_one(user.dict())
    
    return UserResponse(**user.dict())

@api_router.post("/auth/login", response_model=Token)
async def login(form_data: UserLogin):
    user = await db.users.find_one({"username": form_data.username})
    if not user or not verify_password(form_data.password, user["hashed_password"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user["username"]}, expires_delta=access_token_expires
    )
    
    user_response = UserResponse(**user)
    return Token(access_token=access_token, token_type="bearer", user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def read_users_me(current_user: User = Depends(get_current_user)):
    return UserResponse(**current_user.dict())

# User Management Routes
@api_router.get("/users", response_model=List[UserResponse])
async def get_users(current_user: User = Depends(get_current_user)):
    if current_user.role not in [UserRole.ADMIN, UserRole.MANAGER]:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    users = await db.users.find().to_list(1000)
    return [UserResponse(**user) for user in users]

@api_router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: str, user_data: dict, current_user: User = Depends(get_current_user)):
    if current_user.role not in [UserRole.ADMIN, UserRole.MANAGER]:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    user_data["updated_at"] = datetime.utcnow()
    result = await db.users.update_one({"id": user_id}, {"$set": user_data})
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    updated_user = await db.users.find_one({"id": user_id})
    return UserResponse(**updated_user)

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": "User deleted successfully"}

# Project Management Routes
@api_router.post("/projects", response_model=ProjectResponse)
async def create_project(project_data: ProjectCreate, current_user: User = Depends(get_current_user)):
    if current_user.role not in [UserRole.ADMIN, UserRole.MANAGER]:
        raise HTTPException(status_code=403, detail="Not enough permissions to create projects")
    
    project_dict = project_data.dict()
    project_dict["creator_id"] = current_user.id
    project_dict["creator_username"] = current_user.username
    project_dict["members"] = [ProjectMember(
        user_id=current_user.id,
        username=current_user.username,
        access_level=ProjectAccess.ADMIN
    ).dict()]
    
    project = Project(**project_dict)
    await db.projects.insert_one(project.dict())
    
    # Get task counts
    task_count = await db.tasks.count_documents({"project_id": project.id})
    completed_tasks = await db.tasks.count_documents({"project_id": project.id, "status": TaskStatus.COMPLETED})
    pending_tasks = task_count - completed_tasks
    
    response_data = project.dict()
    response_data.update({
        "task_count": task_count,
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks
    })
    
    return ProjectResponse(**response_data)

@api_router.get("/projects", response_model=List[ProjectResponse])
async def get_projects(current_user: User = Depends(get_current_user)):
    # Get projects where user is a member
    projects = await db.projects.find({
        "$or": [
            {"creator_id": current_user.id},
            {"members.user_id": current_user.id}
        ]
    }).to_list(1000)
    
    project_responses = []
    for project in projects:
        # Get task counts
        task_count = await db.tasks.count_documents({"project_id": project["id"]})
        completed_tasks = await db.tasks.count_documents({"project_id": project["id"], "status": TaskStatus.COMPLETED})
        pending_tasks = task_count - completed_tasks
        
        response_data = project.copy()
        response_data.update({
            "task_count": task_count,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks
        })
        project_responses.append(ProjectResponse(**response_data))
    
    return project_responses

@api_router.get("/projects/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str, current_user: User = Depends(get_current_user)):
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Check if user has access to this project
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Get task counts
    task_count = await db.tasks.count_documents({"project_id": project_id})
    completed_tasks = await db.tasks.count_documents({"project_id": project_id, "status": TaskStatus.COMPLETED})
    pending_tasks = task_count - completed_tasks
    
    response_data = project.copy()
    response_data.update({
        "task_count": task_count,
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks
    })
    
    return ProjectResponse(**response_data)

@api_router.put("/projects/{project_id}", response_model=ProjectResponse)
async def update_project(project_id: str, project_data: dict, current_user: User = Depends(get_current_user)):
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Check if user is project creator or admin member
    is_creator = project["creator_id"] == current_user.id
    is_admin_member = any(member["user_id"] == current_user.id and member["access_level"] == ProjectAccess.ADMIN 
                         for member in project["members"])
    
    if not (is_creator or is_admin_member):
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    project_data["updated_at"] = datetime.utcnow()
    result = await db.projects.update_one({"id": project_id}, {"$set": project_data})
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    
    updated_project = await db.projects.find_one({"id": project_id})
    
    # Get task counts
    task_count = await db.tasks.count_documents({"project_id": project_id})
    completed_tasks = await db.tasks.count_documents({"project_id": project_id, "status": TaskStatus.COMPLETED})
    pending_tasks = task_count - completed_tasks
    
    response_data = updated_project.copy()
    response_data.update({
        "task_count": task_count,
        "completed_tasks": completed_tasks,
        "pending_tasks": pending_tasks
    })
    
    return ProjectResponse(**response_data)

# Task Management Routes
@api_router.post("/projects/{project_id}/tasks", response_model=Task)
async def create_task(project_id: str, task_data: TaskCreate, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Get next serial number
    last_task = await db.tasks.find({"project_id": project_id}).sort("serial_number", -1).limit(1).to_list(1)
    serial_number = (last_task[0]["serial_number"] + 1) if last_task else 1
    
    # Get assigned user info if provided
    assigned_username = None
    if task_data.assigned_to:
        assigned_user = await db.users.find_one({"id": task_data.assigned_to})
        if assigned_user:
            assigned_username = assigned_user["username"]
    
    task_dict = task_data.dict()
    task_dict.update({
        "project_id": project_id,
        "serial_number": serial_number,
        "assigned_username": assigned_username
    })
    
    task = Task(**task_dict)
    await db.tasks.insert_one(task.dict())
    
    return task

@api_router.get("/projects/{project_id}/tasks", response_model=List[Task])
async def get_tasks(project_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    tasks = await db.tasks.find({"project_id": project_id}).sort("serial_number", 1).to_list(1000)
    return [Task(**task) for task in tasks]

@api_router.put("/projects/{project_id}/tasks/{task_id}", response_model=Task)
async def update_task(project_id: str, task_id: str, task_data: TaskUpdate, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Get assigned user info if provided
    update_data = task_data.dict(exclude_unset=True)
    if "assigned_to" in update_data and update_data["assigned_to"]:
        assigned_user = await db.users.find_one({"id": update_data["assigned_to"]})
        if assigned_user:
            update_data["assigned_username"] = assigned_user["username"]
    
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id}, 
        {"$set": update_data}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    
    updated_task = await db.tasks.find_one({"id": task_id})
    return Task(**updated_task)

@api_router.delete("/projects/{project_id}/tasks/{task_id}")
async def delete_task(project_id: str, task_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    result = await db.tasks.delete_one({"id": task_id, "project_id": project_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    
    return {"message": "Task deleted successfully"}

# File upload and attachment routes
@api_router.post("/projects/{project_id}/tasks/{task_id}/attachments")
async def upload_attachment(project_id: str, task_id: str, file_data: dict, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Check if task exists
    task = await db.tasks.find_one({"id": task_id, "project_id": project_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Create attachment
    attachment = TaskAttachment(
        filename=file_data["filename"],
        file_type=file_data["file_type"],
        file_data=file_data["file_data"]
    )
    
    # Add to task attachments
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id},
        {"$push": {"attachments": attachment.dict()}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    
    return attachment

@api_router.delete("/projects/{project_id}/tasks/{task_id}/attachments/{attachment_id}")
async def delete_attachment(project_id: str, task_id: str, attachment_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Remove attachment from task
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id},
        {"$pull": {"attachments": {"id": attachment_id}}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task or attachment not found")
    
    return {"message": "Attachment deleted successfully"}

# Export functionality
@api_router.get("/projects/{project_id}/export/{format}")
async def export_project(project_id: str, format: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Get project tasks
    tasks = await db.tasks.find({"project_id": project_id}).sort("serial_number", 1).to_list(1000)
    
    export_data = {
        "project": project,
        "tasks": tasks,
        "exported_at": datetime.utcnow().isoformat(),
        "exported_by": current_user.username
    }
    
    if format.lower() == "json":
        return export_data
    elif format.lower() == "csv":
        # Convert to CSV format
        import io
        import csv
        
        output = io.StringIO()
        writer = csv.writer(output)
        
        # Write header
        writer.writerow([
            'Serial', 'Task Name', 'Description', 'Area', 'Assigned To', 
            'Status', 'Notes', 'References', 'Created At', 'Updated At'
        ])
        
        # Write tasks
        for task in tasks:
            writer.writerow([
                task['serial_number'],
                task['name'],
                task.get('description', ''),
                task['area'],
                task.get('assigned_username', ''),
                task['status'],
                task.get('notes', ''),
                task.get('references', ''),
                task['created_at'],
                task['updated_at']
            ])
        
        csv_content = output.getvalue()
        output.close()
        
        return {
            "content": csv_content,
            "filename": f"{project['name']}_tasks.csv",
            "content_type": "text/csv"
        }
    else:
        raise HTTPException(status_code=400, detail="Unsupported export format")

# Subtask management
@api_router.post("/projects/{project_id}/tasks/{task_id}/subtasks")
async def create_subtask(project_id: str, task_id: str, subtask_data: dict, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Check if task exists
    task = await db.tasks.find_one({"id": task_id, "project_id": project_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Create subtask
    subtask = SubTask(
        name=subtask_data["name"],
        description=subtask_data.get("description"),
        status=TaskStatus(subtask_data.get("status", "Not Started"))
    )
    
    # Add to task subtasks
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id},
        {"$push": {"subtasks": subtask.dict()}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    
    return subtask

@api_router.put("/projects/{project_id}/tasks/{task_id}/subtasks/{subtask_id}")
async def update_subtask(project_id: str, task_id: str, subtask_id: str, subtask_data: dict, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Update subtask in task
    subtask_data["updated_at"] = datetime.utcnow()
    
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id, "subtasks.id": subtask_id},
        {"$set": {f"subtasks.$": subtask_data}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task or subtask not found")
    
    return {"message": "Subtask updated successfully"}

@api_router.delete("/projects/{project_id}/tasks/{task_id}/subtasks/{subtask_id}")
async def delete_subtask(project_id: str, task_id: str, subtask_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Remove subtask from task
    result = await db.tasks.update_one(
        {"id": task_id, "project_id": project_id},
        {"$pull": {"subtasks": {"id": subtask_id}}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Task or subtask not found")
    
# Sharing functionality
@api_router.post("/projects/{project_id}/share")
async def create_share_link(project_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Create a share token
    share_token = str(uuid.uuid4())
    share_data = {
        "project_id": project_id,
        "share_token": share_token,
        "created_by": current_user.id,
        "created_by_username": current_user.username,
        "created_at": datetime.utcnow(),
        "access_count": 0
    }
    
    # Store share link in database
    await db.share_links.insert_one(share_data)
    
    return {
        "share_token": share_token,
        "share_url": f"/share/{share_token}",
        "created_at": share_data["created_at"]
    }

@api_router.get("/share/{share_token}")
async def get_shared_project(share_token: str):
    # Find share link
    share_link = await db.share_links.find_one({"share_token": share_token})
    if not share_link:
        raise HTTPException(status_code=404, detail="Share link not found or expired")
    
    # Get project
    project = await db.projects.find_one({"id": share_link["project_id"]})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Get tasks
    tasks = await db.tasks.find({"project_id": share_link["project_id"]}).sort("serial_number", 1).to_list(1000)
    
    # Increment access count
    await db.share_links.update_one(
        {"share_token": share_token},
        {"$inc": {"access_count": 1}}
    )
    
    # Return readonly project data
    return {
        "project": {
            "name": project["name"],
            "description": project.get("description"),
            "creator_username": project["creator_username"],
            "task_count": len(tasks),
            "completed_tasks": len([t for t in tasks if t["status"] == "Completed"]),
            "pending_tasks": len([t for t in tasks if t["status"] != "Completed"]),
            "created_at": project["created_at"],
            "updated_at": project["updated_at"]
        },
        "tasks": [
            {
                "serial_number": task["serial_number"],
                "name": task["name"],
                "description": task.get("description"),
                "area": task["area"],
                "assigned_username": task.get("assigned_username"),
                "status": task["status"],
                "notes": task.get("notes"),
                "references": task.get("references"),
                "subtasks": task.get("subtasks", []),
                "created_at": task["created_at"],
                "updated_at": task["updated_at"]
            }
            for task in tasks
        ],
        "share_info": {
            "shared_by": share_link["created_by_username"],
            "shared_at": share_link["created_at"],
            "access_count": share_link["access_count"]
        },
        "readonly": True
    }

@api_router.delete("/projects/{project_id}/share/{share_token}")
async def delete_share_link(project_id: str, share_token: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Delete share link
    result = await db.share_links.delete_one({
        "share_token": share_token,
        "project_id": project_id
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Share link not found")
    
    return {"message": "Share link deleted successfully"}

@api_router.get("/projects/{project_id}/share-links")
async def get_project_share_links(project_id: str, current_user: User = Depends(get_current_user)):
    # Check project access
    project = await db.projects.find_one({"id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    has_access = (project["creator_id"] == current_user.id or 
                  any(member["user_id"] == current_user.id for member in project["members"]))
    
    if not has_access:
        raise HTTPException(status_code=403, detail="No access to this project")
    
    # Get all share links for this project
    share_links = await db.share_links.find({"project_id": project_id}).to_list(100)
    
    return [
        {
            "share_token": link["share_token"],
            "share_url": f"/share/{link['share_token']}",
            "created_by": link["created_by_username"],
            "created_at": link["created_at"],
            "access_count": link["access_count"]
        }
        for link in share_links
    ]

# Basic health check
@api_router.get("/")
async def root():
    return {"message": "Project Management API is running", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_db_client():
    # Create indexes for better performance
    await db.users.create_index("username", unique=True)
    await db.users.create_index("email", unique=True)
    await db.projects.create_index("creator_id")
    await db.projects.create_index("members.user_id")
    await db.tasks.create_index("project_id")
    await db.tasks.create_index([("project_id", 1), ("serial_number", 1)])

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()