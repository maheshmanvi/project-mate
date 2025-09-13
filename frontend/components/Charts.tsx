import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { PieChart, BarChart } from 'react-native-gifted-charts';

const screenWidth = Dimensions.get('window').width;

interface Project {
  id: string;
  name: string;
  task_count: number;
  completed_tasks: number;
  pending_tasks: number;
}

interface ChartProps {
  projects: Project[];
}

export const ProjectStatusChart: React.FC<ChartProps> = ({ projects }) => {
  if (projects.length === 0) return null;

  const totalTasks = projects.reduce((sum, p) => sum + p.task_count, 0);
  const totalCompleted = projects.reduce((sum, p) => sum + p.completed_tasks, 0);
  const totalPending = projects.reduce((sum, p) => sum + p.pending_tasks, 0);

  const pieData = [
    {
      value: totalCompleted,
      color: '#10B981',
      text: 'Completed',
    },
    {
      value: totalPending,
      color: '#F59E0B',
      text: 'Pending',
    },
  ];

  return (
    <View style={styles.chartContainer}>
      <Text style={styles.chartTitle}>Overall Task Status</Text>
      <View style={styles.pieChartContainer}>
        <PieChart
          data={pieData}
          radius={60}
          innerRadius={25}
          centerLabelComponent={() => (
            <View style={styles.centerLabel}>
              <Text style={styles.centerLabelNumber}>{totalTasks}</Text>
              <Text style={styles.centerLabelText}>Tasks</Text>
            </View>
          )}
        />
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendColor, { backgroundColor: '#10B981' }]} />
            <Text style={styles.legendText}>Completed ({totalCompleted})</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendColor, { backgroundColor: '#F59E0B' }]} />
            <Text style={styles.legendText}>Pending ({totalPending})</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export const ProjectProgressChart: React.FC<ChartProps> = ({ projects }) => {
  if (projects.length === 0) return null;

  const barData = projects.slice(0, 5).map((project, index) => ({
    value: project.task_count > 0 ? (project.completed_tasks / project.task_count) * 100 : 0,
    label: project.name.length > 8 ? project.name.substring(0, 8) + '...' : project.name,
    frontColor: '#4F46E5',
    gradientColor: '#7C3AED',
    spacing: index === 0 ? 0 : 10,
  }));

  return (
    <View style={styles.chartContainer}>
      <Text style={styles.chartTitle}>Project Progress (%)</Text>
      <View style={styles.barChartContainer}>
        <BarChart
          data={barData}
          width={screenWidth - 80}
          height={180}
          barWidth={30}
          spacing={20}
          initialSpacing={20}
          barBorderRadius={4}
          yAxisThickness={0}
          xAxisThickness={1}
          xAxisColor="#374151"
          yAxisTextStyle={styles.axisText}
          xAxisLabelTextStyle={styles.axisText}
          maxValue={100}
          noOfSections={4}
          stepValue={25}
          isAnimated
          animationDuration={1000}
          renderTooltip={(item: any, index: number) => (
            <View style={styles.tooltip}>
              <Text style={styles.tooltipText}>{Math.round(item.value)}%</Text>
            </View>
          )}
        />
      </View>
    </View>
  );
};

export const TaskDistributionChart: React.FC<ChartProps> = ({ projects }) => {
  if (projects.length === 0) return null;

  // Calculate tasks per project for top 6 projects
  const chartData = projects
    .slice(0, 6)
    .map((project, index) => ({
      value: project.task_count,
      color: `hsl(${index * 60}, 70%, 50%)`,
      text: project.name.length > 10 ? project.name.substring(0, 10) + '...' : project.name,
    }));

  return (
    <View style={styles.chartContainer}>
      <Text style={styles.chartTitle}>Task Distribution by Project</Text>
      <View style={styles.pieChartContainer}>
        <PieChart
          data={chartData}
          radius={70}
          innerRadius={30}
          centerLabelComponent={() => (
            <View style={styles.centerLabel}>
              <Text style={styles.centerLabelNumber}>{projects.length}</Text>
              <Text style={styles.centerLabelText}>Projects</Text>
            </View>
          )}
        />
        <View style={styles.legend}>
          {chartData.map((item, index) => (
            <View key={index} style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: item.color }]} />
              <Text style={styles.legendText}>{item.text} ({item.value})</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  chartContainer: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    marginHorizontal: 20,
    borderWidth: 1,
    borderColor: '#374151',
  },
  chartTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 20,
    textAlign: 'center',
  },
  pieChartContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barChartContainer: {
    alignItems: 'center',
  },
  centerLabel: {
    alignItems: 'center',
  },
  centerLabelNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  centerLabelText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  legend: {
    flex: 1,
    marginLeft: 20,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  legendColor: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  legendText: {
    fontSize: 12,
    color: '#E5E7EB',
    flex: 1,
  },
  axisText: {
    color: '#9CA3AF',
    fontSize: 10,
  },
  tooltip: {
    backgroundColor: '#374151',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  tooltipText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
});