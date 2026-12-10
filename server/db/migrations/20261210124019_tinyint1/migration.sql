ALTER TABLE `indicator_result` MODIFY COLUMN `start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `indicator_result` MODIFY COLUMN `persistent` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `indicator_result` MODIFY COLUMN `use_start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `job` MODIFY COLUMN `start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `job` MODIFY COLUMN `persistent` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `job` MODIFY COLUMN `use_start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `patient_exists` MODIFY COLUMN `patient_found` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result_set` MODIFY COLUMN `start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result_set` MODIFY COLUMN `persistent` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result_set` MODIFY COLUMN `use_start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result` MODIFY COLUMN `start_of_day_snapshot` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result` MODIFY COLUMN `persistent` tinyint(1) NOT NULL;--> statement-breakpoint
ALTER TABLE `query_result` MODIFY COLUMN `use_start_of_day_snapshot` tinyint(1) NOT NULL;