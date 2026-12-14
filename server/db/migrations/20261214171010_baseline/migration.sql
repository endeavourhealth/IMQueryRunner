CREATE TABLE `cohort_results` (
	`query_result_id` bigint,
	`entity_id` bigint,
	`entity_org_id` bigint
);
--> statement-breakpoint
CREATE TABLE `dataset_results` (
	`query_result_id` bigint,
	`entity_id` bigint,
	`column_group` varchar(255),
	`json` json,
	`entity_org_id` bigint
);
--> statement-breakpoint
CREATE TABLE `indicator_result` (
	`id` bigint AUTO_INCREMENT PRIMARY KEY,
	`query_iri` varchar(255),
	`query_result_set_id` bigint,
	`search_date` date,
	`achievement_date` date,
	`start_time` datetime,
	`end_time` datetime,
	`start_of_day_snapshot` boolean,
	`persistent` boolean,
	`use_start_of_day_snapshot` boolean,
	`version` bigint
);
--> statement-breakpoint
CREATE TABLE `job` (
	`id` bigint AUTO_INCREMENT PRIMARY KEY,
	`job_name` varchar(255),
	`query_requests` json,
	`start_of_day_snapshot` boolean,
	`persistent` boolean,
	`use_start_of_day_snapshot` boolean,
	`user_id` varchar(45),
	`queue_date` datetime,
	`run_date` datetime,
	`finish_date` datetime,
	`status` varchar(45),
	`error` json
);
--> statement-breakpoint
CREATE TABLE `patient_exists` (
	`query_iri` varchar(512) NOT NULL,
	`patient_id` varchar(64) NOT NULL,
	`step_no` int NOT NULL,
	`cte_name` varchar(128) NOT NULL,
	`patient_found` boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE `query_dependency` (
	`parent_query_result_id` bigint NOT NULL,
	`sub_query_result_id` bigint NOT NULL,
	CONSTRAINT PRIMARY KEY(`parent_query_result_id`,`sub_query_result_id`)
);
--> statement-breakpoint
CREATE TABLE `query_result_set` (
	`id` bigint AUTO_INCREMENT PRIMARY KEY,
	`start_time` datetime,
	`end_time` datetime,
	`start_of_day_snapshot` boolean,
	`persistent` boolean,
	`use_start_of_day_snapshot` boolean,
	`job_id` bigint,
	`user_id` varchar(45),
	`query_iri` varchar(100),
	`search_date` date,
	`achievement_date` date
);
--> statement-breakpoint
CREATE TABLE `query_result` (
	`id` bigint AUTO_INCREMENT PRIMARY KEY,
	`query_iri` varchar(255),
	`query_result_set_id` bigint,
	`indicator_result_id` bigint,
	`search_date` date,
	`achievement_date` date,
	`start_time` datetime,
	`end_time` datetime,
	`start_of_day_snapshot` boolean,
	`persistent` boolean,
	`use_start_of_day_snapshot` boolean,
	`version` bigint,
	`executed_sql` mediumtext,
	`cached_from_query_result_id` bigint,
	`query_type` varchar(255),
	`status` varchar(45) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_qr_entity` ON `cohort_results` (`query_result_id`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_qr_entity` ON `dataset_results` (`query_result_id`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_job_user_queue_date` ON `job` (`user_id`,`queue_date`);--> statement-breakpoint
CREATE INDEX `idx_patient_exists_iri_patient` ON `patient_exists` (`query_iri`,`patient_id`);--> statement-breakpoint
CREATE INDEX `idx_query_dependency_sub` ON `query_dependency` (`sub_query_result_id`);--> statement-breakpoint
CREATE INDEX `idx_query_result_set_iri` ON `query_result` (`query_result_set_id`,`query_iri`);--> statement-breakpoint
CREATE INDEX `idx_query_result_daily_cache` ON `query_result` (`query_iri`,`version`,`start_of_day_snapshot`,`status`,`end_time`);--> statement-breakpoint
ALTER TABLE `cohort_results` ADD CONSTRAINT `cohort_results_query_result_id_query_result_id_fkey` FOREIGN KEY (`query_result_id`) REFERENCES `query_result`(`id`);--> statement-breakpoint
ALTER TABLE `dataset_results` ADD CONSTRAINT `dataset_results_query_result_id_query_result_id_fkey` FOREIGN KEY (`query_result_id`) REFERENCES `query_result`(`id`);--> statement-breakpoint
ALTER TABLE `indicator_result` ADD CONSTRAINT `indicator_result_query_result_set_id_query_result_set_id_fkey` FOREIGN KEY (`query_result_set_id`) REFERENCES `query_result_set`(`id`);--> statement-breakpoint
ALTER TABLE `query_dependency` ADD CONSTRAINT `query_dependency_parent_query_result_id_query_result_id_fkey` FOREIGN KEY (`parent_query_result_id`) REFERENCES `query_result`(`id`);--> statement-breakpoint
ALTER TABLE `query_dependency` ADD CONSTRAINT `query_dependency_sub_query_result_id_query_result_id_fkey` FOREIGN KEY (`sub_query_result_id`) REFERENCES `query_result`(`id`);--> statement-breakpoint
ALTER TABLE `query_result_set` ADD CONSTRAINT `query_result_set_job_id_job_id_fkey` FOREIGN KEY (`job_id`) REFERENCES `job`(`id`);--> statement-breakpoint
ALTER TABLE `query_result` ADD CONSTRAINT `query_result_query_result_set_id_query_result_set_id_fkey` FOREIGN KEY (`query_result_set_id`) REFERENCES `query_result_set`(`id`);--> statement-breakpoint
ALTER TABLE `query_result` ADD CONSTRAINT `query_result_indicator_result_id_indicator_result_id_fkey` FOREIGN KEY (`indicator_result_id`) REFERENCES `indicator_result`(`id`);