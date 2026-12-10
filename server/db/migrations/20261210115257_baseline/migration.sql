CREATE TABLE `cohort_results` (
	`query_result_id` int NOT NULL,
	`entity_id` int NOT NULL,
	`entity_org_id` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `dataset_results` (
	`query_result_id` int NOT NULL,
	`entity_id` int NOT NULL,
	`column_group` varchar(255) NOT NULL,
	`json` json NOT NULL,
	`entity_org_id` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `indicator_result` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`query_iri` varchar(255) NOT NULL,
	`query_result_set_id` int,
	`search_date` date,
	`achievement_date` date,
	`start_time` datetime(6),
	`end_time` datetime(6),
	`start_of_day_snapshot` bit(1),
	`persistent` bit(1),
	`use_start_of_day_snapshot` bit(1),
	`version` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `job` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`job_name` varchar(255) NOT NULL,
	`query_requests` json NOT NULL,
	`start_of_day_snapshot` bit(1),
	`persistent` bit(1),
	`use_start_of_day_snapshot` bit(1),
	`user_id` varchar(45) NOT NULL,
	`queue_date` datetime(6) NOT NULL,
	`run_date` datetime(6) NOT NULL,
	`finish_date` datetime(6),
	`status` varchar(45) NOT NULL,
	`error` json
);
--> statement-breakpoint
CREATE TABLE `patient_exists` (
	`query_iri` varchar(512) NOT NULL,
	`patient_id` varchar(64) NOT NULL,
	`step_no` int NOT NULL,
	`cte_name` varchar(128) NOT NULL,
	`patient_found` tinyint NOT NULL
);
--> statement-breakpoint
CREATE TABLE `query_dependency` (
	`parent_query_result_id` int NOT NULL,
	`sub_query_result_id` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`parent_query_result_id`,`sub_query_result_id`)
);
--> statement-breakpoint
CREATE TABLE `query_result_set` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`start_time` datetime(6) NOT NULL,
	`end_time` datetime(6),
	`start_of_day_snapshot` bit(1),
	`persistent` bit(1),
	`use_start_of_day_snapshot` bit(1),
	`query_iri` varchar(255) NOT NULL,
	`search_date` date,
	`achievement_date` date,
	`job_id` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `query_result` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`query_iri` varchar(255) NOT NULL,
	`query_result_set_id` int,
	`indicator_result_id` int,
	`search_date` date,
	`achievement_date` date,
	`start_time` datetime(6),
	`end_time` datetime(6),
	`start_of_day_snapshot` bit(1),
	`persistent` bit(1),
	`use_start_of_day_snapshot` bit(1),
	`executed_sql` mediumtext,
	`cached_from_query_result_id` int,
	`version` int NOT NULL,
	`query_type` varchar(255) NOT NULL,
	`status` varchar(45) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_qr_entity` ON `cohort_results` (`query_result_id`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_qr_entity` ON `dataset_results` (`query_result_id`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_job_user_queue_date` ON `job` (`user_id`,`queue_date`);--> statement-breakpoint
CREATE INDEX `idx_patient_exists_iri_patient` ON `patient_exists` (`query_iri`,`patient_id`);--> statement-breakpoint
CREATE INDEX `idx_query_dependency_sub` ON `query_dependency` (`sub_query_result_id`);--> statement-breakpoint
CREATE INDEX `idx_query_result_set_iri` ON `query_result` (`query_result_set_id`,`query_iri`);--> statement-breakpoint
CREATE INDEX `idx_query_result_daily_cache` ON `query_result` (`query_iri`,`version`,`start_of_day_snapshot`,`status`,`end_time`);