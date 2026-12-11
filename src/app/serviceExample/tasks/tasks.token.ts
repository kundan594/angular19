import { InjectionToken } from '@angular/core';
import { TasksService } from './tasks.service';

export const TasksServiceToken = new InjectionToken<TasksService>(
  'tasks-service-token'
);
