import React, { useState, useEffect, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  SafeAreaView,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Picker } from '@react-native-picker/picker';

const BACKEND_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

// Types
interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'manager' | 'developer' | 'tester';
}

interface ProjectMember {
  user_id: string;
  username: string;
  access_level: 'read-only' | 'editor' | 'admin';
}

interface Project {
  id: string;
  name: string;
  description?: string;
  creator_id: string;
  creator_username: string;
  members: ProjectMember[];
  task_count: number;
  completed_tasks: number;
  pending_tasks: number;
  created_at: string;
  updated_at: string;
}

interface SubTask {
  id: string;
  name: string;
  description?: string;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
}

interface TaskAttachment {
  id: string;
  filename: string;
  file_type: string;
  file_data: string;
  uploaded_at: string;
}

interface Task {
  id: string;
  project_id: string;
  serial_number: number;
  name: string;
  description?: string;
  area: 'backend' | 'frontend' | 'both';
  assigned_to?: string;
  assigned_username?: string;
  status: TaskStatus;
  attachments: TaskAttachment[];
  notes?: string;
  references?: string;
  subtasks: SubTask[];
  created_at: string;
  updated_at: string;
}

type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'On Hold' | 'Discontinued' | 'Stopped' | 'Incomplete';

const ProjectDetailsScreen: React.FC = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [showEditTask, setShowEditTask] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadAuthData();
  }, []);

  useEffect(() => {
    if (token && id) {
      fetchProjectDetails();
      fetchTasks();
      fetchUsers();
    }
  }, [token, id]);

  const loadAuthData = async () => {
    try {
      const storedToken = await AsyncStorage.getItem('auth_token');
      const storedUser = await AsyncStorage.getItem('user_data');
      
      if (storedToken && storedUser) {
        setToken(storedToken);
        setCurrentUser(JSON.parse(storedUser));
      } else {
        router.replace('/');
      }
    } catch (error) {
      console.error('Error loading auth data:', error);
      router.replace('/');
    }
  };

  const fetchProjectDetails = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/projects/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProject(data);
      } else if (response.status === 404) {
        Alert.alert('Error', 'Project not found');
        router.back();
      } else if (response.status === 403) {
        Alert.alert('Error', 'You do not have access to this project');
        router.back();
      }
    } catch (error) {
      console.error('Error fetching project:', error);
      Alert.alert('Error', 'Failed to load project details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchTasks = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/projects/${id}/tasks`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setTasks(data);
      }
    } catch (error) {
      console.error('Error fetching tasks:', error);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/users`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUsers(data);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProjectDetails();
    fetchTasks();
  };

  const toggleTaskExpansion = (taskId: string) => {
    const newExpanded = new Set(expandedTasks);
    if (newExpanded.has(taskId)) {
      newExpanded.delete(taskId);
    } else {
      newExpanded.add(taskId);
    }
    setExpandedTasks(newExpanded);
  };

  const getStatusColor = (status: TaskStatus): string => {
    switch (status) {
      case 'Completed': return '#10B981';
      case 'In Progress': return '#3B82F6';
      case 'On Hold': return '#F59E0B';
      case 'Not Started': return '#6B7280';
      case 'Discontinued': return '#EF4444';
      case 'Stopped': return '#EF4444';
      case 'Incomplete': return '#F59E0B';
      default: return '#6B7280';
    }
  };

  const getAreaColor = (area: 'backend' | 'frontend' | 'both'): string => {
    switch (area) {
      case 'backend': return '#8B5CF6';
      case 'frontend': return '#06B6D4';
      case 'both': return '#10B981';
      default: return '#6B7280';
    }
  };

  const TaskCard: React.FC<{ task: Task }> = ({ task }) => {
    const isExpanded = expandedTasks.has(task.id);
    const hasSubtasks = task.subtasks && task.subtasks.length > 0;

    return (
      <View style={styles.taskCard}>
        <TouchableOpacity
          style={styles.taskHeader}
          onPress={() => hasSubtasks && toggleTaskExpansion(task.id)}
        >
          <View style={styles.taskInfo}>
            <View style={styles.taskRow}>
              <Text style={styles.taskSerial}>#{task.serial_number}</Text>
              <Text style={styles.taskName}>{task.name}</Text>
              {hasSubtasks && (
                <Ionicons 
                  name={isExpanded ? 'chevron-up' : 'chevron-down'} 
                  size={16} 
                  color="#9CA3AF" 
                />
              )}
            </View>
            
            {task.description && (
              <Text style={styles.taskDescription} numberOfLines={2}>
                {task.description}
              </Text>
            )}
            
            <View style={styles.taskMeta}>
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(task.status) + '20' }]}>
                <Text style={[styles.statusText, { color: getStatusColor(task.status) }]}>
                  {task.status}
                </Text>
              </View>
              
              <View style={[styles.areaBadge, { backgroundColor: getAreaColor(task.area) + '20' }]}>
                <Text style={[styles.areaText, { color: getAreaColor(task.area) }]}>
                  {task.area}
                </Text>
              </View>
              
              {task.assigned_username && (
                <View style={styles.assigneeBadge}>
                  <Ionicons name="person" size={12} color="#9CA3AF" />
                  <Text style={styles.assigneeText}>{task.assigned_username}</Text>
                </View>
              )}
            </View>
            
            {task.attachments && task.attachments.length > 0 && (
              <View style={styles.attachmentInfo}>
                <Ionicons name="attach" size={14} color="#9CA3AF" />
                <Text style={styles.attachmentText}>
                  {task.attachments.length} attachment{task.attachments.length > 1 ? 's' : ''}
                </Text>
              </View>
            )}
          </View>
          
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => {
              setSelectedTask(task);
              setShowEditTask(true);
            }}
          >
            <Ionicons name="create-outline" size={18} color="#4F46E5" />
          </TouchableOpacity>
        </TouchableOpacity>
        
        {isExpanded && hasSubtasks && (
          <View style={styles.subtasksContainer}>
            <Text style={styles.subtasksTitle}>Subtasks:</Text>
            {task.subtasks.map((subtask) => (
              <View key={subtask.id} style={styles.subtaskItem}>
                <View style={[styles.subtaskStatus, { backgroundColor: getStatusColor(subtask.status) }]} />
                <Text style={styles.subtaskName}>{subtask.name}</Text>
                <Text style={[styles.subtaskStatusText, { color: getStatusColor(subtask.status) }]}>
                  {subtask.status}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Loading project details...</Text>
      </View>
    );
  }

  if (!project) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="alert-circle-outline" size={64} color="#EF4444" />
        <Text style={styles.errorText}>Project not found</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => router.back()}>
          <Text style={styles.primaryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a1a" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.projectName}>{project.name}</Text>
          <Text style={styles.projectCreator}>by {project.creator_username}</Text>
        </View>
        <TouchableOpacity style={styles.menuButton}>
          <Ionicons name="ellipsis-vertical" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Project Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{project.task_count}</Text>
          <Text style={styles.statLabel}>Total Tasks</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: '#10B981' }]}>{project.completed_tasks}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: '#F59E0B' }]}>{project.pending_tasks}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{project.members.length}</Text>
          <Text style={styles.statLabel}>Members</Text>
        </View>
      </View>

      {/* Tasks Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Tasks</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setShowCreateTask(true)}
        >
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.tasksList}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {tasks.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="list-outline" size={64} color="#6B7280" />
            <Text style={styles.emptyTitle}>No Tasks Yet</Text>
            <Text style={styles.emptySubtitle}>
              Create your first task to start managing your project
            </Text>
            <TouchableOpacity 
              style={styles.primaryButton}
              onPress={() => setShowCreateTask(true)}
            >
              <Text style={styles.primaryButtonText}>Create Task</Text>
            </TouchableOpacity>
          </View>
        ) : (
          tasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))
        )}
      </ScrollView>

      {/* Create/Edit Task Modals */}
      {showCreateTask && (
        <CreateTaskModal 
          visible={showCreateTask}
          projectId={id!}
          users={users}
          onClose={() => setShowCreateTask(false)}
          onSuccess={() => {
            setShowCreateTask(false);
            fetchTasks();
            fetchProjectDetails();
          }}
        />
      )}

      {showEditTask && selectedTask && (
        <EditTaskModal 
          visible={showEditTask}
          task={selectedTask}
          users={users}
          onClose={() => {
            setShowEditTask(false);
            setSelectedTask(null);
          }}
          onSuccess={() => {
            setShowEditTask(false);
            setSelectedTask(null);
            fetchTasks();
            fetchProjectDetails();
          }}
        />
      )}
    </SafeAreaView>
  );
};

// Create Task Modal Component
const CreateTaskModal: React.FC<{
  visible: boolean;
  projectId: string;
  users: User[];
  onClose: () => void;
  onSuccess: () => void;
}> = ({ visible, projectId, users, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    area: 'both' as 'backend' | 'frontend' | 'both',
    assigned_to: '',
    status: 'Not Started' as TaskStatus,
    notes: '',
    references: '',
  });
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!formData.name.trim()) {
      Alert.alert('Error', 'Task name is required');
      return;
    }

    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim() || null,
          area: formData.area,
          assigned_to: formData.assigned_to || null,
          status: formData.status,
          notes: formData.notes.trim() || null,
          references: formData.references.trim() || null,
        }),
      });

      if (response.ok) {
        Alert.alert('Success', 'Task created successfully!');
        setFormData({
          name: '',
          description: '',
          area: 'both',
          assigned_to: '',
          status: 'Not Started',
          notes: '',
          references: '',
        });
        onSuccess();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.detail || 'Failed to create task');
      }
    } catch (error) {
      Alert.alert('Error', 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const updateFormData = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Create New Task</Text>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Task Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter task name"
              placeholderTextColor="#6B7280"
              value={formData.name}
              onChangeText={(value) => updateFormData('name', value)}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Task description"
              placeholderTextColor="#6B7280"
              value={formData.description}
              onChangeText={(value) => updateFormData('description', value)}
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Area</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.area}
                onValueChange={(value) => updateFormData('area', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Backend" value="backend" color="#FFFFFF" />
                <Picker.Item label="Frontend" value="frontend" color="#FFFFFF" />
                <Picker.Item label="Both" value="both" color="#FFFFFF" />
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Assign To</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.assigned_to}
                onValueChange={(value) => updateFormData('assigned_to', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Unassigned" value="" color="#6B7280" />
                {users.map((user) => (
                  <Picker.Item key={user.id} label={`${user.username} (${user.role})`} value={user.id} color="#FFFFFF" />
                ))}
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Status</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.status}
                onValueChange={(value) => updateFormData('status', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Not Started" value="Not Started" color="#FFFFFF" />
                <Picker.Item label="In Progress" value="In Progress" color="#FFFFFF" />
                <Picker.Item label="Completed" value="Completed" color="#FFFFFF" />
                <Picker.Item label="On Hold" value="On Hold" color="#FFFFFF" />
                <Picker.Item label="Discontinued" value="Discontinued" color="#FFFFFF" />
                <Picker.Item label="Stopped" value="Stopped" color="#FFFFFF" />
                <Picker.Item label="Incomplete" value="Incomplete" color="#FFFFFF" />
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Additional notes"
              placeholderTextColor="#6B7280"
              value={formData.notes}
              onChangeText={(value) => updateFormData('notes', value)}
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>References</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Links, documents, or references"
              placeholderTextColor="#6B7280"
              value={formData.references}
              onChangeText={(value) => updateFormData('references', value)}
              multiline
              numberOfLines={2}
            />
          </View>

          <TouchableOpacity 
            style={styles.primaryButton} 
            onPress={handleCreate}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>Create Task</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// Edit Task Modal Component
const EditTaskModal: React.FC<{
  visible: boolean;
  task: Task;
  users: User[];
  onClose: () => void;
  onSuccess: () => void;
}> = ({ visible, task, users, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    name: task.name,
    description: task.description || '',
    area: task.area,
    assigned_to: task.assigned_to || '',
    status: task.status,
    notes: task.notes || '',
    references: task.references || '',
  });
  const [loading, setLoading] = useState(false);

  const handleUpdate = async () => {
    if (!formData.name.trim()) {
      Alert.alert('Error', 'Task name is required');
      return;
    }

    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/projects/${task.project_id}/tasks/${task.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim() || null,
          area: formData.area,
          assigned_to: formData.assigned_to || null,
          status: formData.status,
          notes: formData.notes.trim() || null,
          references: formData.references.trim() || null,
        }),
      });

      if (response.ok) {
        Alert.alert('Success', 'Task updated successfully!');
        onSuccess();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.detail || 'Failed to update task');
      }
    } catch (error) {
      Alert.alert('Error', 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive', 
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('auth_token');
              const response = await fetch(`${BACKEND_URL}/api/projects/${task.project_id}/tasks/${task.id}`, {
                method: 'DELETE',
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
              });

              if (response.ok) {
                Alert.alert('Success', 'Task deleted successfully!');
                onSuccess();
              } else {
                Alert.alert('Error', 'Failed to delete task');
              }
            } catch (error) {
              Alert.alert('Error', 'Something went wrong');
            }
          }
        },
      ]
    );
  };

  const updateFormData = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Edit Task #{task.serial_number}</Text>
          <View style={styles.modalHeaderActions}>
            <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
              <Ionicons name="trash-outline" size={22} color="#EF4444" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Task Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter task name"
              placeholderTextColor="#6B7280"
              value={formData.name}
              onChangeText={(value) => updateFormData('name', value)}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Task description"
              placeholderTextColor="#6B7280"
              value={formData.description}
              onChangeText={(value) => updateFormData('description', value)}
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Area</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.area}
                onValueChange={(value) => updateFormData('area', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Backend" value="backend" color="#FFFFFF" />
                <Picker.Item label="Frontend" value="frontend" color="#FFFFFF" />
                <Picker.Item label="Both" value="both" color="#FFFFFF" />
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Assign To</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.assigned_to}
                onValueChange={(value) => updateFormData('assigned_to', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Unassigned" value="" color="#6B7280" />
                {users.map((user) => (
                  <Picker.Item key={user.id} label={`${user.username} (${user.role})`} value={user.id} color="#FFFFFF" />
                ))}
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Status</Text>
            <View style={styles.pickerContainer}>
              <Picker
                selectedValue={formData.status}
                onValueChange={(value) => updateFormData('status', value)}
                style={styles.picker}
                dropdownIconColor="#FFFFFF"
              >
                <Picker.Item label="Not Started" value="Not Started" color="#FFFFFF" />
                <Picker.Item label="In Progress" value="In Progress" color="#FFFFFF" />
                <Picker.Item label="Completed" value="Completed" color="#FFFFFF" />
                <Picker.Item label="On Hold" value="On Hold" color="#FFFFFF" />
                <Picker.Item label="Discontinued" value="Discontinued" color="#FFFFFF" />
                <Picker.Item label="Stopped" value="Stopped" color="#FFFFFF" />
                <Picker.Item label="Incomplete" value="Incomplete" color="#FFFFFF" />
              </Picker>
            </View>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Additional notes"
              placeholderTextColor="#6B7280"
              value={formData.notes}
              onChangeText={(value) => updateFormData('notes', value)}
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>References</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Links, documents, or references"
              placeholderTextColor="#6B7280"
              value={formData.references}
              onChangeText={(value) => updateFormData('references', value)}
              multiline
              numberOfLines={2}
            />
          </View>

          <TouchableOpacity 
            style={styles.primaryButton} 
            onPress={handleUpdate}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>Update Task</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#111827',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    color: '#9CA3AF',
    marginTop: 16,
    fontSize: 16,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 24,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1F2937',
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  headerTitle: {
    flex: 1,
  },
  projectName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  projectCreator: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 2,
  },
  menuButton: {
    padding: 8,
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#1F2937',
    padding: 16,
    marginHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#374151',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  statLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  addButton: {
    backgroundColor: '#4F46E5',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tasksList: {
    flex: 1,
    paddingHorizontal: 24,
  },
  taskCard: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#374151',
    overflow: 'hidden',
  },
  taskHeader: {
    flexDirection: 'row',
    padding: 16,
  },
  taskInfo: {
    flex: 1,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  taskSerial: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4F46E5',
    marginRight: 8,
  },
  taskName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
  },
  taskDescription: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 12,
    lineHeight: 20,
  },
  taskMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  areaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 4,
  },
  areaText: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  assigneeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#374151',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 4,
  },
  assigneeText: {
    fontSize: 12,
    color: '#9CA3AF',
    marginLeft: 4,
  },
  attachmentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  attachmentText: {
    fontSize: 12,
    color: '#9CA3AF',
    marginLeft: 4,
  },
  editButton: {
    padding: 8,
    alignSelf: 'flex-start',
  },
  subtasksContainer: {
    borderTopWidth: 1,
    borderTopColor: '#374151',
    padding: 16,
    backgroundColor: '#1A1A1A',
  },
  subtasksTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  subtaskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#2D3748',
    borderRadius: 8,
    marginBottom: 8,
  },
  subtaskStatus: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 12,
  },
  subtaskName: {
    flex: 1,
    fontSize: 14,
    color: '#FFFFFF',
  },
  subtaskStatusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 64,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    marginBottom: 32,
    paddingHorizontal: 32,
  },
  primaryButton: {
    backgroundColor: '#4F46E5',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#111827',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1F2937',
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteButton: {
    padding: 8,
    marginRight: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  modalBody: {
    flex: 1,
    padding: 24,
  },
  inputContainer: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    color: '#FFFFFF',
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  pickerContainer: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
    overflow: 'hidden',
  },
  picker: {
    backgroundColor: '#1F2937',
    color: '#FFFFFF',
  },
});

export default ProjectDetailsScreen;