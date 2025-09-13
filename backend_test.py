#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Project Management System
Tests all authentication, user management, project management, and task management endpoints
"""

import requests
import json
import uuid
from datetime import datetime
import sys
import os

# Get backend URL from environment
BACKEND_URL = "https://projectmate.preview.emergentagent.com/api"

class ProjectManagementAPITester:
    def __init__(self):
        self.base_url = BACKEND_URL
        self.session = requests.Session()
        self.test_users = {}
        self.test_projects = {}
        self.test_tasks = {}
        self.auth_tokens = {}
        
    def log(self, message, level="INFO"):
        """Log test messages with timestamp"""
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        print(f"[{timestamp}] [{level}] {message}")
        
    def test_health_check(self):
        """Test basic health endpoints"""
        self.log("Testing health check endpoints...")
        
        try:
            # Test root endpoint
            response = self.session.get(f"{self.base_url}/")
            if response.status_code == 200:
                self.log("✅ Root endpoint working")
                self.log(f"Response: {response.json()}")
            else:
                self.log(f"❌ Root endpoint failed: {response.status_code}", "ERROR")
                return False
                
            # Test health endpoint
            response = self.session.get(f"{self.base_url}/health")
            if response.status_code == 200:
                self.log("✅ Health endpoint working")
                self.log(f"Response: {response.json()}")
            else:
                self.log(f"❌ Health endpoint failed: {response.status_code}", "ERROR")
                return False
                
            return True
        except Exception as e:
            self.log(f"❌ Health check failed with exception: {str(e)}", "ERROR")
            return False
    
    def test_user_registration(self):
        """Test user registration with different roles"""
        self.log("Testing user registration...")
        
        test_users_data = [
            {
                "username": "admin_user",
                "email": "admin@projectmate.com",
                "contact_info": "+1234567890",
                "role": "admin",
                "password": "AdminPass123!"
            },
            {
                "username": "manager_user", 
                "email": "manager@projectmate.com",
                "contact_info": "+1234567891",
                "role": "manager",
                "password": "ManagerPass123!"
            },
            {
                "username": "developer_user",
                "email": "developer@projectmate.com", 
                "contact_info": "+1234567892",
                "role": "developer",
                "password": "DevPass123!"
            },
            {
                "username": "tester_user",
                "email": "tester@projectmate.com",
                "contact_info": "+1234567893", 
                "role": "tester",
                "password": "TestPass123!"
            }
        ]
        
        success_count = 0
        for user_data in test_users_data:
            try:
                response = self.session.post(f"{self.base_url}/auth/register", json=user_data)
                if response.status_code == 200:
                    user_response = response.json()
                    self.test_users[user_data["username"]] = {
                        "data": user_data,
                        "response": user_response
                    }
                    self.log(f"✅ Successfully registered {user_data['role']} user: {user_data['username']}")
                    success_count += 1
                else:
                    self.log(f"❌ Failed to register {user_data['username']}: {response.status_code} - {response.text}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception during registration of {user_data['username']}: {str(e)}", "ERROR")
        
        # Test duplicate registration
        try:
            response = self.session.post(f"{self.base_url}/auth/register", json=test_users_data[0])
            if response.status_code == 400:
                self.log("✅ Duplicate registration properly rejected")
                success_count += 1
            else:
                self.log(f"❌ Duplicate registration should have been rejected: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception during duplicate registration test: {str(e)}", "ERROR")
            
        return success_count >= 4  # At least 4 users registered + duplicate check
    
    def test_user_login(self):
        """Test user login and token generation"""
        self.log("Testing user login...")
        
        success_count = 0
        for username, user_info in self.test_users.items():
            try:
                login_data = {
                    "username": username,
                    "password": user_info["data"]["password"]
                }
                
                response = self.session.post(f"{self.base_url}/auth/login", json=login_data)
                if response.status_code == 200:
                    token_response = response.json()
                    self.auth_tokens[username] = token_response["access_token"]
                    self.log(f"✅ Successfully logged in user: {username}")
                    self.log(f"Token type: {token_response['token_type']}")
                    success_count += 1
                else:
                    self.log(f"❌ Failed to login {username}: {response.status_code} - {response.text}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception during login of {username}: {str(e)}", "ERROR")
        
        # Test invalid login
        try:
            invalid_login = {"username": "nonexistent", "password": "wrongpass"}
            response = self.session.post(f"{self.base_url}/auth/login", json=invalid_login)
            if response.status_code == 401:
                self.log("✅ Invalid login properly rejected")
                success_count += 1
            else:
                self.log(f"❌ Invalid login should have been rejected: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception during invalid login test: {str(e)}", "ERROR")
            
        return success_count >= 4  # At least 4 users logged in + invalid login check
    
    def test_get_current_user(self):
        """Test getting current user info with auth token"""
        self.log("Testing get current user endpoint...")
        
        success_count = 0
        for username, token in self.auth_tokens.items():
            try:
                headers = {"Authorization": f"Bearer {token}"}
                response = self.session.get(f"{self.base_url}/auth/me", headers=headers)
                
                if response.status_code == 200:
                    user_info = response.json()
                    if user_info["username"] == username:
                        self.log(f"✅ Successfully retrieved current user info for: {username}")
                        success_count += 1
                    else:
                        self.log(f"❌ Username mismatch for {username}: got {user_info['username']}", "ERROR")
                else:
                    self.log(f"❌ Failed to get current user for {username}: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception getting current user for {username}: {str(e)}", "ERROR")
        
        # Test unauthorized access
        try:
            response = self.session.get(f"{self.base_url}/auth/me")
            if response.status_code == 401:
                self.log("✅ Unauthorized access properly rejected")
                success_count += 1
            else:
                self.log(f"❌ Unauthorized access should have been rejected: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception during unauthorized access test: {str(e)}", "ERROR")
            
        return success_count >= 4
    
    def test_user_management(self):
        """Test user management endpoints (admin/manager only)"""
        self.log("Testing user management endpoints...")
        
        success_count = 0
        
        # Test getting all users with admin token
        admin_token = self.auth_tokens.get("admin_user")
        if admin_token:
            try:
                headers = {"Authorization": f"Bearer {admin_token}"}
                response = self.session.get(f"{self.base_url}/users", headers=headers)
                
                if response.status_code == 200:
                    users = response.json()
                    self.log(f"✅ Admin successfully retrieved {len(users)} users")
                    success_count += 1
                else:
                    self.log(f"❌ Admin failed to get users: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception getting users with admin token: {str(e)}", "ERROR")
        
        # Test getting all users with manager token
        manager_token = self.auth_tokens.get("manager_user")
        if manager_token:
            try:
                headers = {"Authorization": f"Bearer {manager_token}"}
                response = self.session.get(f"{self.base_url}/users", headers=headers)
                
                if response.status_code == 200:
                    users = response.json()
                    self.log(f"✅ Manager successfully retrieved {len(users)} users")
                    success_count += 1
                else:
                    self.log(f"❌ Manager failed to get users: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception getting users with manager token: {str(e)}", "ERROR")
        
        # Test unauthorized access with developer token
        developer_token = self.auth_tokens.get("developer_user")
        if developer_token:
            try:
                headers = {"Authorization": f"Bearer {developer_token}"}
                response = self.session.get(f"{self.base_url}/users", headers=headers)
                
                if response.status_code == 403:
                    self.log("✅ Developer properly denied access to user list")
                    success_count += 1
                else:
                    self.log(f"❌ Developer should have been denied access: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception testing developer access denial: {str(e)}", "ERROR")
        
        # Test user update (admin only for delete, admin/manager for update)
        if admin_token and "tester_user" in self.test_users:
            try:
                tester_id = self.test_users["tester_user"]["response"]["id"]
                update_data = {"contact_info": "+9999999999"}
                headers = {"Authorization": f"Bearer {admin_token}"}
                
                response = self.session.put(f"{self.base_url}/users/{tester_id}", 
                                          json=update_data, headers=headers)
                
                if response.status_code == 200:
                    self.log("✅ Admin successfully updated user")
                    success_count += 1
                else:
                    self.log(f"❌ Admin failed to update user: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception updating user: {str(e)}", "ERROR")
        
        return success_count >= 3
    
    def test_project_management(self):
        """Test project management endpoints"""
        self.log("Testing project management endpoints...")
        
        success_count = 0
        
        # Test project creation with admin
        admin_token = self.auth_tokens.get("admin_user")
        if admin_token:
            try:
                project_data = {
                    "name": "Test Project Alpha",
                    "description": "A comprehensive test project for API validation",
                    "backup_email": "backup@projectmate.com"
                }
                headers = {"Authorization": f"Bearer {admin_token}"}
                
                response = self.session.post(f"{self.base_url}/projects", 
                                           json=project_data, headers=headers)
                
                if response.status_code == 200:
                    project = response.json()
                    self.test_projects["admin_project"] = project
                    self.log(f"✅ Admin successfully created project: {project['name']}")
                    self.log(f"Project ID: {project['id']}")
                    success_count += 1
                else:
                    self.log(f"❌ Admin failed to create project: {response.status_code} - {response.text}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception creating project with admin: {str(e)}", "ERROR")
        
        # Test project creation with manager
        manager_token = self.auth_tokens.get("manager_user")
        if manager_token:
            try:
                project_data = {
                    "name": "Manager Test Project",
                    "description": "Project created by manager role"
                }
                headers = {"Authorization": f"Bearer {manager_token}"}
                
                response = self.session.post(f"{self.base_url}/projects", 
                                           json=project_data, headers=headers)
                
                if response.status_code == 200:
                    project = response.json()
                    self.test_projects["manager_project"] = project
                    self.log(f"✅ Manager successfully created project: {project['name']}")
                    success_count += 1
                else:
                    self.log(f"❌ Manager failed to create project: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception creating project with manager: {str(e)}", "ERROR")
        
        # Test unauthorized project creation with developer
        developer_token = self.auth_tokens.get("developer_user")
        if developer_token:
            try:
                project_data = {
                    "name": "Unauthorized Project",
                    "description": "This should fail"
                }
                headers = {"Authorization": f"Bearer {developer_token}"}
                
                response = self.session.post(f"{self.base_url}/projects", 
                                           json=project_data, headers=headers)
                
                if response.status_code == 403:
                    self.log("✅ Developer properly denied project creation")
                    success_count += 1
                else:
                    self.log(f"❌ Developer should have been denied project creation: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception testing developer project creation denial: {str(e)}", "ERROR")
        
        # Test getting projects
        if admin_token:
            try:
                headers = {"Authorization": f"Bearer {admin_token}"}
                response = self.session.get(f"{self.base_url}/projects", headers=headers)
                
                if response.status_code == 200:
                    projects = response.json()
                    self.log(f"✅ Admin successfully retrieved {len(projects)} projects")
                    success_count += 1
                else:
                    self.log(f"❌ Admin failed to get projects: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception getting projects: {str(e)}", "ERROR")
        
        # Test getting single project
        if admin_token and "admin_project" in self.test_projects:
            try:
                project_id = self.test_projects["admin_project"]["id"]
                headers = {"Authorization": f"Bearer {admin_token}"}
                response = self.session.get(f"{self.base_url}/projects/{project_id}", headers=headers)
                
                if response.status_code == 200:
                    project = response.json()
                    self.log(f"✅ Successfully retrieved single project: {project['name']}")
                    self.log(f"Task stats - Total: {project['task_count']}, Completed: {project['completed_tasks']}, Pending: {project['pending_tasks']}")
                    success_count += 1
                else:
                    self.log(f"❌ Failed to get single project: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception getting single project: {str(e)}", "ERROR")
        
        return success_count >= 4
    
    def test_task_management(self):
        """Test task management endpoints"""
        self.log("Testing task management endpoints...")
        
        success_count = 0
        
        if not self.test_projects:
            self.log("❌ No test projects available for task testing", "ERROR")
            return False
        
        admin_token = self.auth_tokens.get("admin_user")
        project_id = self.test_projects.get("admin_project", {}).get("id")
        
        if not admin_token or not project_id:
            self.log("❌ Missing admin token or project ID for task testing", "ERROR")
            return False
        
        # Test task creation
        try:
            task_data = {
                "name": "Implement User Authentication",
                "description": "Create secure user authentication system with JWT tokens",
                "area": "backend",
                "assigned_to": self.test_users["developer_user"]["response"]["id"],
                "status": "Not Started",
                "notes": "Use bcrypt for password hashing",
                "references": "https://fastapi.tiangolo.com/tutorial/security/"
            }
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = self.session.post(f"{self.base_url}/projects/{project_id}/tasks", 
                                       json=task_data, headers=headers)
            
            if response.status_code == 200:
                task = response.json()
                self.test_tasks["auth_task"] = task
                self.log(f"✅ Successfully created task: {task['name']}")
                self.log(f"Task ID: {task['id']}, Serial: {task['serial_number']}")
                success_count += 1
            else:
                self.log(f"❌ Failed to create task: {response.status_code} - {response.text}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception creating task: {str(e)}", "ERROR")
        
        # Create another task
        try:
            task_data = {
                "name": "Design User Interface",
                "description": "Create responsive UI for project management",
                "area": "frontend",
                "assigned_to": self.test_users["tester_user"]["response"]["id"],
                "status": "In Progress"
            }
            headers = {"Authorization": f"Bearer {admin_token}"}
            
            response = self.session.post(f"{self.base_url}/projects/{project_id}/tasks", 
                                       json=task_data, headers=headers)
            
            if response.status_code == 200:
                task = response.json()
                self.test_tasks["ui_task"] = task
                self.log(f"✅ Successfully created second task: {task['name']}")
                success_count += 1
            else:
                self.log(f"❌ Failed to create second task: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception creating second task: {str(e)}", "ERROR")
        
        # Test getting tasks
        try:
            headers = {"Authorization": f"Bearer {admin_token}"}
            response = self.session.get(f"{self.base_url}/projects/{project_id}/tasks", headers=headers)
            
            if response.status_code == 200:
                tasks = response.json()
                self.log(f"✅ Successfully retrieved {len(tasks)} tasks")
                for task in tasks:
                    self.log(f"  - Task {task['serial_number']}: {task['name']} ({task['status']})")
                success_count += 1
            else:
                self.log(f"❌ Failed to get tasks: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception getting tasks: {str(e)}", "ERROR")
        
        # Test task update
        if "auth_task" in self.test_tasks:
            try:
                task_id = self.test_tasks["auth_task"]["id"]
                update_data = {
                    "status": "Completed",
                    "notes": "Authentication system implemented successfully with JWT and bcrypt"
                }
                headers = {"Authorization": f"Bearer {admin_token}"}
                
                response = self.session.put(f"{self.base_url}/projects/{project_id}/tasks/{task_id}", 
                                          json=update_data, headers=headers)
                
                if response.status_code == 200:
                    updated_task = response.json()
                    self.log(f"✅ Successfully updated task status to: {updated_task['status']}")
                    success_count += 1
                else:
                    self.log(f"❌ Failed to update task: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception updating task: {str(e)}", "ERROR")
        
        # Test task deletion
        if "ui_task" in self.test_tasks:
            try:
                task_id = self.test_tasks["ui_task"]["id"]
                headers = {"Authorization": f"Bearer {admin_token}"}
                
                response = self.session.delete(f"{self.base_url}/projects/{project_id}/tasks/{task_id}", 
                                             headers=headers)
                
                if response.status_code == 200:
                    self.log("✅ Successfully deleted task")
                    success_count += 1
                else:
                    self.log(f"❌ Failed to delete task: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception deleting task: {str(e)}", "ERROR")
        
        # Test unauthorized task access
        developer_token = self.auth_tokens.get("developer_user")
        if developer_token and "manager_project" in self.test_projects:
            try:
                manager_project_id = self.test_projects["manager_project"]["id"]
                headers = {"Authorization": f"Bearer {developer_token}"}
                
                response = self.session.get(f"{self.base_url}/projects/{manager_project_id}/tasks", 
                                          headers=headers)
                
                if response.status_code == 403:
                    self.log("✅ Developer properly denied access to manager's project tasks")
                    success_count += 1
                else:
                    self.log(f"❌ Developer should have been denied access: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception testing unauthorized task access: {str(e)}", "ERROR")
        
        return success_count >= 4
    
    def test_edge_cases(self):
        """Test various edge cases and error conditions"""
        self.log("Testing edge cases and error conditions...")
        
        success_count = 0
        admin_token = self.auth_tokens.get("admin_user")
        
        # Test invalid project ID
        if admin_token:
            try:
                fake_project_id = str(uuid.uuid4())
                headers = {"Authorization": f"Bearer {admin_token}"}
                response = self.session.get(f"{self.base_url}/projects/{fake_project_id}", headers=headers)
                
                if response.status_code == 404:
                    self.log("✅ Invalid project ID properly returns 404")
                    success_count += 1
                else:
                    self.log(f"❌ Invalid project ID should return 404: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception testing invalid project ID: {str(e)}", "ERROR")
        
        # Test invalid task ID
        if admin_token and self.test_projects:
            try:
                project_id = list(self.test_projects.values())[0]["id"]
                fake_task_id = str(uuid.uuid4())
                headers = {"Authorization": f"Bearer {admin_token}"}
                
                response = self.session.get(f"{self.base_url}/projects/{project_id}/tasks/{fake_task_id}", 
                                          headers=headers)
                
                if response.status_code == 404:
                    self.log("✅ Invalid task ID properly returns 404")
                    success_count += 1
                else:
                    self.log(f"❌ Invalid task ID should return 404: {response.status_code}", "ERROR")
            except Exception as e:
                self.log(f"❌ Exception testing invalid task ID: {str(e)}", "ERROR")
        
        # Test malformed JWT token
        try:
            headers = {"Authorization": "Bearer invalid_token_here"}
            response = self.session.get(f"{self.base_url}/auth/me", headers=headers)
            
            if response.status_code == 401:
                self.log("✅ Malformed JWT token properly rejected")
                success_count += 1
            else:
                self.log(f"❌ Malformed JWT should be rejected: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception testing malformed JWT: {str(e)}", "ERROR")
        
        # Test missing required fields in registration
        try:
            incomplete_user = {
                "username": "incomplete_user",
                # Missing email, role, password
            }
            response = self.session.post(f"{self.base_url}/auth/register", json=incomplete_user)
            
            if response.status_code == 422:  # Validation error
                self.log("✅ Incomplete registration data properly rejected")
                success_count += 1
            else:
                self.log(f"❌ Incomplete registration should be rejected: {response.status_code}", "ERROR")
        except Exception as e:
            self.log(f"❌ Exception testing incomplete registration: {str(e)}", "ERROR")
        
        return success_count >= 3
    
    def run_all_tests(self):
        """Run all test suites"""
        self.log("=" * 80)
        self.log("STARTING COMPREHENSIVE PROJECT MANAGEMENT API TESTS")
        self.log("=" * 80)
        
        test_results = {}
        
        # Run test suites
        test_results["health_check"] = self.test_health_check()
        test_results["user_registration"] = self.test_user_registration()
        test_results["user_login"] = self.test_user_login()
        test_results["get_current_user"] = self.test_get_current_user()
        test_results["user_management"] = self.test_user_management()
        test_results["project_management"] = self.test_project_management()
        test_results["task_management"] = self.test_task_management()
        test_results["edge_cases"] = self.test_edge_cases()
        
        # Summary
        self.log("=" * 80)
        self.log("TEST RESULTS SUMMARY")
        self.log("=" * 80)
        
        passed = 0
        total = len(test_results)
        
        for test_name, result in test_results.items():
            status = "✅ PASSED" if result else "❌ FAILED"
            self.log(f"{test_name.replace('_', ' ').title()}: {status}")
            if result:
                passed += 1
        
        self.log("=" * 80)
        self.log(f"OVERALL RESULT: {passed}/{total} test suites passed")
        
        if passed == total:
            self.log("🎉 ALL TESTS PASSED! Project Management API is working correctly.")
            return True
        else:
            self.log(f"⚠️  {total - passed} test suite(s) failed. Please check the logs above.")
            return False

def main():
    """Main test execution"""
    tester = ProjectManagementAPITester()
    
    print(f"Testing Project Management API at: {BACKEND_URL}")
    print("=" * 80)
    
    success = tester.run_all_tests()
    
    if success:
        sys.exit(0)
    else:
        sys.exit(1)

if __name__ == "__main__":
    main()