import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ProjectStatusChart, ProjectProgressChart, TaskDistributionChart } from '../components/Charts';

const BACKEND_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;

interface Project {
  id: string;
  name: string;
  description?: string;
  creator_username: string;
  task_count: number;
  completed_tasks: number;
  pending_tasks: number;
  created_at: string;
  updated_at: string;
}

interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'manager' | 'developer' | 'tester';
}

const AnalyticsScreen: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    loadAuthData();
  }, []);

  useEffect(() => {
    if (token) {
      fetchProjects();
    }
  }, [token]);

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

  const fetchProjects = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/projects`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProjects(data);
      } else {
        console.error('Failed to fetch projects');
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProjects();
  };

  const exportData = async (format: string) => {
    if (projects.length === 0) {
      Alert.alert('No Data', 'No projects to export');
      return;
    }

    try {
      // For now, just export the first project as an example
      const firstProject = projects[0];
      const response = await fetch(`${BACKEND_URL}/api/projects/${firstProject.id}/export/${format}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        
        if (format === 'csv') {
          Alert.alert('Export Successful', `Data exported: ${data.filename}`);
          // In a real app, you would download or share the file
          console.log('CSV Content:', data.content);
        } else {
          Alert.alert('Export Successful', 'Data exported as JSON');
          console.log('JSON Data:', data);
        }
      } else {
        Alert.alert('Export Failed', 'Unable to export data');
      }
    } catch (error) {
      Alert.alert('Export Error', 'Something went wrong during export');
    }
  };

  // Calculate analytics
  const totalProjects = projects.length;
  const totalTasks = projects.reduce((sum, p) => sum + p.task_count, 0);
  const totalCompleted = projects.reduce((sum, p) => sum + p.completed_tasks, 0);
  const totalPending = projects.reduce((sum, p) => sum + p.pending_tasks, 0);
  const completionRate = totalTasks > 0 ? ((totalCompleted / totalTasks) * 100).toFixed(1) : '0';

  const StatCard: React.FC<{ title: string; value: string; color: string; icon: string }> = ({ title, value, color, icon }) => (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: color + '20' }]}>
        <Ionicons name={icon as any} size={24} color={color} />
      </View>
      <View style={styles.statContent}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Loading analytics...</Text>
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
          <Text style={styles.headerTitleText}>Analytics Dashboard</Text>
          <Text style={styles.headerSubtitle}>Project insights and metrics</Text>
        </View>
        <TouchableOpacity style={styles.menuButton}>
          <Ionicons name="ellipsis-vertical" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Key Metrics */}
        <View style={styles.metricsContainer}>
          <Text style={styles.sectionTitle}>Key Metrics</Text>
          <View style={styles.metricsGrid}>
            <StatCard
              title="Total Projects"
              value={totalProjects.toString()}
              color="#4F46E5"
              icon="folder-outline"
            />
            <StatCard
              title="Total Tasks"
              value={totalTasks.toString()}
              color="#06B6D4"
              icon="list-outline"
            />
            <StatCard
              title="Completed"
              value={totalCompleted.toString()}
              color="#10B981"
              icon="checkmark-circle-outline"
            />
            <StatCard
              title="Completion Rate"
              value={completionRate + '%'}
              color="#F59E0B"
              icon="analytics-outline"
            />
          </View>
        </View>

        {/* Charts */}
        {projects.length > 0 && (
          <>
            <ProjectStatusChart projects={projects} />
            <ProjectProgressChart projects={projects} />
            <TaskDistributionChart projects={projects} />
          </>
        )}

        {/* Export Options */}
        <View style={styles.exportContainer}>
          <Text style={styles.sectionTitle}>Export Data</Text>
          <View style={styles.exportButtons}>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => exportData('json')}
            >
              <Ionicons name="document-text-outline" size={20} color="#4F46E5" />
              <Text style={styles.exportButtonText}>Export JSON</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => exportData('csv')}
            >
              <Ionicons name="grid-outline" size={20} color="#10B981" />
              <Text style={styles.exportButtonText}>Export CSV</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Project Performance */}
        <View style={styles.performanceContainer}>
          <Text style={styles.sectionTitle}>Project Performance</Text>
          {projects.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="bar-chart-outline" size={48} color="#6B7280" />
              <Text style={styles.emptyTitle}>No Projects</Text>
              <Text style={styles.emptySubtitle}>Create projects to see analytics</Text>
            </View>
          ) : (
            projects.slice(0, 5).map((project) => {
              const progress = project.task_count > 0 ? (project.completed_tasks / project.task_count) * 100 : 0;
              return (
                <TouchableOpacity 
                  key={project.id} 
                  style={styles.performanceItem}
                  onPress={() => router.push(`/project/${project.id}`)}
                >
                  <View style={styles.performanceInfo}>
                    <Text style={styles.performanceName}>{project.name}</Text>
                    <Text style={styles.performanceStats}>
                      {project.completed_tasks}/{project.task_count} tasks completed
                    </Text>
                  </View>
                  <View style={styles.performanceProgress}>
                    <View style={styles.progressBar}>
                      <View 
                        style={[
                          styles.progressFill, 
                          { width: `${Math.min(progress, 100)}%` }
                        ]} 
                      />
                    </View>
                    <Text style={styles.progressText}>{Math.round(progress)}%</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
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
  },
  loadingText: {
    color: '#9CA3AF',
    marginTop: 16,
    fontSize: 16,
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
  headerTitleText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 2,
  },
  menuButton: {
    padding: 8,
  },
  content: {
    flex: 1,
  },
  metricsContainer: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 16,
    width: '48%',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#374151',
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statContent: {
    flex: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  statTitle: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
  exportContainer: {
    padding: 20,
  },
  exportButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  exportButtonText: {
    color: '#FFFFFF',
    marginLeft: 8,
    fontWeight: '600',
  },
  performanceContainer: {
    padding: 20,
  },
  performanceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#374151',
  },
  performanceInfo: {
    flex: 1,
    marginRight: 16,
  },
  performanceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  performanceStats: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  performanceProgress: {
    alignItems: 'center',
  },
  progressBar: {
    width: 80,
    height: 6,
    backgroundColor: '#374151',
    borderRadius: 3,
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4F46E5',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
  },
});

export default AnalyticsScreen;