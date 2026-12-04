import { describe, expect, expectTypeOf, it } from "vitest";
import type { Plugin } from "./";
import * as arthronModule from "./";
import { arthron, createPlugin } from "./";

describe("public surface", () => {
  it("exports exactly the documented values", () => {
    expect(Object.keys(arthronModule).sort()).toEqual(
      [
        "ArthronError",
        "createErrorInterceptor",
        "createMiddleware",
        "createPlugin",
        "createRequestInterceptor",
        "createResponseInterceptor",
        "arthron",
        "isArthronError",
        "SchemaMismatchError",
      ].sort(),
    );
  });
  it("leaves the plugins' types to arthron/plugins", () => {
    // @ts-expect-error import LogEvent from "arthron/plugins"
    expectTypeOf<import("./").LogEvent>().not.toBeNever();
    // @ts-expect-error import LoggingOptions from "arthron/plugins"
    expectTypeOf<import("./").LoggingOptions>().not.toBeNever();
    // @ts-expect-error import TimeoutOptions from "arthron/plugins"
    expectTypeOf<import("./").TimeoutOptions>().not.toBeNever();
    // @ts-expect-error import RetryOptions from "arthron/plugins"
    expectTypeOf<import("./").RetryOptions>().not.toBeNever();
  });
  it("exports the pathParams option the methods add", () => {
    // A declaration file that names a method's type needs it exported.
    expectTypeOf<{ pathParams: { id: number } }>().toExtend<
      import("./").PathParamsOption<"/users/{id}", { id: number }>
    >();
    expectTypeOf<{ pathParams: { ID: number } }>().not.toExtend<
      import("./").PathParamsOption<"/users/{id}", { ID: number }>
    >();
  });
  it("names the client's types after what they are", () => {
    expectTypeOf(arthron()).toEqualTypeOf<import("./").ArthronClient>();
    // Types only: calling get() here would send a request no test awaits.
    expectTypeOf(arthron().get).returns.toEqualTypeOf<
      import("./").ResponsePromise
    >();
    expectTypeOf(arthron)
      .parameter(0)
      .toEqualTypeOf<import("./").ArthronClientOptions | undefined>();
    expectTypeOf(arthron().request)
      .parameter(1)
      .toEqualTypeOf<import("./").RequestOptionsWithMethod>();
    // @ts-expect-error Arthron is ArthronClient since 2.0
    expectTypeOf<import("./").Arthron>().not.toBeNever();
    // @ts-expect-error ArthronConfig is ArthronClientOptions since 2.0
    expectTypeOf<import("./").ArthronConfig>().not.toBeNever();
    // @ts-expect-error ArthronPromise is ResponsePromise since 2.0
    expectTypeOf<import("./").ArthronPromise>().not.toBeNever();
    // @ts-expect-error RequestInitWithBody is RequestOptionsWithMethod since 2.0
    expectTypeOf<import("./").RequestInitWithBody>().not.toBeNever();
  });
  it("writes the headers type into the fields that take it, with no name of its own", () => {
    expectTypeOf<{ authorization: null }>().toExtend<
      NonNullable<import("./").ArthronClientOptions["headers"]>
    >();
    expectTypeOf<import("./").RequestOptions["headers"]>().toEqualTypeOf<
      import("./").ArthronClientOptions["headers"]
    >();
    // @ts-expect-error HeadersOption is written into `headers` since 2.0
    expectTypeOf<import("./").HeadersOption>().not.toBeNever();
  });
  it("groups the schema types under ArthronSchema", () => {
    expectTypeOf<
      import("./").ArthronSchema.Infer<import("./").ArthronSchema<unknown, 1>>
    >().toEqualTypeOf<1>();
    // @ts-expect-error StandardSchemaV1 is ArthronSchema since 2.0
    expectTypeOf<import("./").StandardSchemaV1>().not.toBeNever();
    // @ts-expect-error InferOutput is ArthronSchema.Infer since 2.0
    expectTypeOf<import("./").InferOutput<never>>().not.toBeNever();
    // @ts-expect-error SchemaIssue is ArthronSchema.Issue since 2.0
    expectTypeOf<import("./").SchemaIssue>().not.toBeNever();
  });
  it("exports what new ArthronError() takes, with requestContext", () => {
    expectTypeOf<
      ConstructorParameters<typeof import("./").ArthronError>[0]
    >().toEqualTypeOf<import("./").ArthronErrorOptions>();
    expectTypeOf<import("./").ArthronErrorOptions>().toHaveProperty(
      "requestContext",
    );
    expectTypeOf<import("./").ArthronError>().not.toHaveProperty("request");
  });
  it("drops the 1.x define helpers for create…", () => {
    // @ts-expect-error definePlugin is createPlugin since 2.0
    expectTypeOf<typeof import("./").definePlugin>().not.toBeNever();
    expectTypeOf(
      createPlugin({ pluginName: "x", requestInterceptor: (c) => c }),
    ).toEqualTypeOf<Plugin>();
  });
  it("arthron() accepts no config", () => {
    expect(() => arthron()).not.toThrow();
  });
});
