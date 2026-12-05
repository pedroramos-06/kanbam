package com.example.kanban.support;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Runs N tasks on N threads and releases them together through a latch, so the
 * operations actually contend for the same rows.
 *
 * <p>The thread and iteration counts live here on purpose: they define the size
 * of the race the suite proves, and later tasks must not lower them.
 */
public final class ConcurrencySupport {

    /** Competing requests per race. */
    public static final int THREADS = 8;

    /** Repetitions of every race; enough to catch a check-then-act window. */
    public static final int ITERATIONS = 25;

    private static final long TASK_TIMEOUT_SECONDS = 60;

    private ConcurrencySupport() {
    }

    @FunctionalInterface
    public interface Task<T> {

        T run() throws Exception;
    }

    /**
     * Starts {@code threads} workers, waits until all of them are ready, then
     * releases them at once. Returns each worker's result in submission order.
     */
    public static <T> List<T> runTogether(int threads, Task<T> task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<T>> futures = new ArrayList<>(threads);
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    return task.run();
                }));
            }
            if (!ready.await(TASK_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                throw new IllegalStateException("workers did not become ready in time");
            }
            start.countDown();
            List<T> outcomes = new ArrayList<>(threads);
            for (Future<T> future : futures) {
                outcomes.add(future.get(TASK_TIMEOUT_SECONDS, TimeUnit.SECONDS));
            }
            return outcomes;
        } finally {
            pool.shutdownNow();
        }
    }
}
